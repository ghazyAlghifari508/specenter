/**
 * Narrow type declarations for the installed `midtrans-client` SDK.
 *
 * The published @types package only declares the constructor options and
 * `Snap.createTransaction` / `CoreApi.charge`, while the installed 1.4.3
 * runtime also exposes `CoreApi.transaction.status()` (verified in
 * `node_modules/midtrans-client/lib/transaction.js`) and accepts documented
 * Snap request fields. This augmentation declares exactly the surface the
 * application uses; every provider response is still validated at runtime.
 */
export {}

declare module 'midtrans-client' {
  interface SnapTransactionParameters {
    item_details?: Array<{
      id: string
      price: number
      quantity: number
      name: string
    }>
    customer_details?: {
      first_name?: string
      email?: string
    }
    expiry?: {
      unit: 'minutes' | 'hours' | 'days'
      duration: number
    }
    callbacks?: {
      finish?: string
      error?: string
      pending?: string
    }
  }

  interface CoreApi {
    transaction: {
      status(orderId: string): Promise<unknown>
    }
  }
}
