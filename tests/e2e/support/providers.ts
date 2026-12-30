import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { z } from 'zod'
import { answerFor } from './ai-answers'

/**
 * Local stand-ins for the services Specenter talks to. They only imitate the
 * provider side of each protocol; Specenter's own code runs unchanged.
 */

const IdentitySchema = z.object({ id: z.string(), name: z.string(), email: z.string() })
export type ProviderIdentity = z.infer<typeof IdentitySchema>

/** The authorization code carries who signed in, so no account list is needed. */
export function encodeIdentity(identity: ProviderIdentity): string {
  return Buffer.from(JSON.stringify(identity)).toString('base64url')
}

function decodeIdentity(code: string): ProviderIdentity {
  return IdentitySchema.parse(JSON.parse(Buffer.from(code, 'base64url').toString('utf8')))
}

const ChatRequestSchema = z.object({
  messages: z.array(z.object({ role: z.string(), content: z.unknown() })),
})
const SnapRequestSchema = z.object({
  transaction_details: z.object({ order_id: z.string(), gross_amount: z.number() }),
})

interface Payment {
  amount: number
  status: string
}
const PaymentSchema: z.ZodType<Payment> = z.object({ amount: z.number(), status: z.string() })
const payments = new Map<string, Payment>()

/** Every AI request received, and the ones a test wants to fail, by their text. */
const NeedlesSchema = z.array(z.string().min(1)).min(1)
const aiRequests: string[] = []
const aiFailures = new Map<string, string[]>()
const containsAll = (text: string, needles: string[]) =>
  needles.every((needle) => text.includes(needle))

async function bodyOf(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = []
  for await (const chunk of request) chunks.push(Buffer.from(chunk))
  return Buffer.concat(chunks).toString('utf8')
}

function send(response: ServerResponse, status: number, body: unknown) {
  response.writeHead(status, { 'content-type': 'application/json' })
  response.end(JSON.stringify(body))
}

function messageText(content: unknown): string {
  if (typeof content === 'string') return content
  const parts = z.array(z.object({ text: z.string() })).safeParse(content)
  return parts.success ? parts.data.map((part) => part.text).join('') : ''
}

/** Streams one answer the way the OpenAI-compatible gateway does. */
function streamCompletion(response: ServerResponse, text: string) {
  response.writeHead(200, { 'content-type': 'text/event-stream' })
  const event = (delta: unknown, finish: string | null, usage?: unknown) =>
    response.write(
      `data: ${JSON.stringify({
        id: 'e2e',
        object: 'chat.completion.chunk',
        created: 0,
        model: 'e2e-model',
        choices: [{ index: 0, delta, finish_reason: finish }],
        ...(usage ? { usage } : {}),
      })}\n\n`,
    )
  for (let start = 0; start < text.length; start += 400) {
    event({ role: 'assistant', content: text.slice(start, start + 400) }, null)
  }
  event({}, 'stop', { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 })
  response.end('data: [DONE]\n\n')
}

function idToken(identity: ProviderIdentity): string {
  const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
  return `${part({ alg: 'none' })}.${part({
    sub: identity.id,
    name: identity.name,
    email: identity.email,
    email_verified: true,
    aud: process.env.GOOGLE_CLIENT_ID,
    iss: 'https://accounts.google.com',
  })}.e2e`
}

async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
  const url = new URL(request.url ?? '/', 'http://providers')
  const body = await bodyOf(request)
  const bearer = request.headers.authorization?.replace(/^(Bearer|token) /i, '') ?? ''

  switch (`${request.method} ${url.pathname}`) {
    case 'POST /v1/chat/completions': {
      const { messages } = ChatRequestSchema.parse(JSON.parse(body))
      const textOf = (role: string) =>
        messages
          .filter((message) => message.role === role)
          .map((message) => messageText(message.content))
          .join('\n')
      const text = `${textOf('system')}\n${textOf('user')}`
      aiRequests.push(text)
      if ([...aiFailures.values()].some((needles) => containsAll(text, needles))) {
        send(response, 503, { error: { message: 'The model is overloaded.' } })
        return
      }
      streamCompletion(response, JSON.stringify(answerFor(textOf('system'), textOf('user'))))
      return
    }
    case 'POST /oauth2.googleapis.com/token': {
      const identity = decodeIdentity(new URLSearchParams(body).get('code') ?? '')
      send(response, 200, {
        access_token: 'e2e-access',
        id_token: idToken(identity),
        token_type: 'Bearer',
        expires_in: 3600,
      })
      return
    }
    case 'POST /github.com/login/oauth/access_token':
      send(response, 200, {
        access_token: new URLSearchParams(body).get('code'),
        token_type: 'bearer',
        scope: 'read:user,user:email',
      })
      return
    case 'GET /api.github.com/user': {
      const identity = decodeIdentity(bearer)
      send(response, 200, {
        id: identity.id,
        login: identity.id,
        name: identity.name,
        email: identity.email,
        avatar_url: null,
      })
      return
    }
    case 'GET /api.github.com/user/emails':
      send(response, 200, [
        { email: decodeIdentity(bearer).email, primary: true, verified: true, visibility: null },
      ])
      return
    case 'POST /app.sandbox.midtrans.com/snap/v1/transactions': {
      const order = SnapRequestSchema.parse(JSON.parse(body)).transaction_details
      payments.set(order.order_id, { amount: order.gross_amount, status: 'pending' })
      send(response, 201, {
        token: `e2e-${order.order_id}`,
        redirect_url: `https://app.sandbox.midtrans.com/snap/v4/redirection/${order.order_id}`,
      })
      return
    }
  }

  const statusOf = /^\/api\.sandbox\.midtrans\.com\/v2\/([^/]+)\/status$/.exec(url.pathname)?.[1]
  if (statusOf) {
    const payment = payments.get(statusOf)
    if (!payment) {
      send(response, 404, { status_code: '404', status_message: "Transaction doesn't exist." })
      return
    }
    send(response, 200, {
      order_id: statusOf,
      status_code: payment.status === 'pending' ? '201' : '200',
      gross_amount: `${payment.amount}.00`,
      transaction_status: payment.status,
      transaction_id: `e2e-${statusOf}`,
      payment_type: 'qris',
      fraud_status: 'accept',
      currency: 'IDR',
    })
    return
  }

  // Lets a test decide what the payment provider reports for an order.
  const controlled = /^\/control\/payments\/([^/]+)$/.exec(url.pathname)?.[1]
  if (controlled && request.method === 'PUT') {
    payments.set(controlled, PaymentSchema.parse(JSON.parse(body)))
    send(response, 200, {})
    return
  }

  // Lets a test make matching AI requests fail until it removes the rule.
  const failure = /^\/control\/ai\/failures\/([^/]+)$/.exec(url.pathname)?.[1]
  if (failure && request.method === 'PUT') {
    aiFailures.set(failure, NeedlesSchema.parse(JSON.parse(body)))
    send(response, 200, {})
    return
  }
  if (failure && request.method === 'DELETE') {
    aiFailures.delete(failure)
    send(response, 200, {})
    return
  }
  if (url.pathname === '/control/ai/count') {
    const needles = NeedlesSchema.parse(JSON.parse(body))
    send(response, 200, { count: aiRequests.filter((text) => containsAll(text, needles)).length })
    return
  }
  send(response, 404, { error: `No stand-in for ${request.method} ${url.pathname}` })
}

export function startProviders(port: number): Promise<void> {
  const server = createServer((request, response) => {
    handle(request, response).catch((error: unknown) => {
      console.error('[e2e providers]', request.method, request.url, error)
      if (!response.headersSent) send(response, 500, { error: 'Stand-in failed' })
      else response.end()
    })
  })
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', resolve)
  })
}
