import { z } from 'zod'

export const DESIGN_EDIT_MESSAGE_TYPE = 'specenter:design-edit'
export const DESIGN_EDIT_COMMAND_TYPE = 'specenter:design-edit-command'

const RectSchema = z.object({
  left: z.number(),
  top: z.number(),
  width: z.number(),
  height: z.number(),
})

export const DesignEditElementKindSchema = z.enum([
  'heading',
  'paragraph',
  'button',
  'link',
  'label',
  'input',
  'image',
  'card',
  'container',
  'element',
])
export type DesignEditElementKind = z.infer<typeof DesignEditElementKindSchema>

export const DesignEditTargetSchema = z.object({
  elementId: z.string().nullable(),
  path: z.array(z.number().int().min(0)),
  tag: z.string().min(1),
  signature: z.string().min(1),
})
export type DesignEditTarget = z.infer<typeof DesignEditTargetSchema>

export const DesignEditElementInfoSchema = DesignEditTargetSchema.extend({
  label: z.string(),
  kind: DesignEditElementKindSchema,
  textEditable: z.boolean(),
  rect: RectSchema,
})
export type DesignEditElementInfo = z.infer<typeof DesignEditElementInfoSchema>

const CommonMessageFields = {
  type: z.literal(DESIGN_EDIT_MESSAGE_TYPE),
  sessionId: z.string().min(1),
  screenId: z.string().min(1),
  projectId: z.string().min(1),
  artifactId: z.string().min(1),
  versionId: z.string().min(1),
}

export const DesignEditMessageSchema = z.discriminatedUnion('event', [
  z
    .object({
      ...CommonMessageFields,
      event: z.literal('select'),
      element: DesignEditElementInfoSchema,
    })
    .strict(),
  z.object({ ...CommonMessageFields, event: z.literal('rect'), rect: RectSchema }).strict(),
  z.object({ ...CommonMessageFields, event: z.literal('clear') }).strict(),
  z
    .object({
      ...CommonMessageFields,
      event: z.literal('text-start'),
      element: DesignEditTargetSchema,
      label: z.string(),
    })
    .strict(),
  z
    .object({
      ...CommonMessageFields,
      event: z.literal('text-commit'),
      target: DesignEditTargetSchema,
      label: z.string(),
      text: z.string(),
    })
    .strict(),
  z.object({ ...CommonMessageFields, event: z.literal('text-cancel') }).strict(),
  z.object({ ...CommonMessageFields, event: z.literal('escape') }).strict(),
])
export type DesignEditMessage = z.infer<typeof DesignEditMessageSchema>

export function parseDesignEditMessage(data: unknown): DesignEditMessage | null {
  const parsed = DesignEditMessageSchema.safeParse(data)
  return parsed.success ? parsed.data : null
}

export interface DesignEditTrustInput {
  message: DesignEditMessage
  sessionId: string
  projectId: string
  artifactId: string
  versionId: string
  screenId: string
  sourceMatchesFrame: boolean
}

export function isTrustedDesignEditMessage(input: DesignEditTrustInput): boolean {
  const { message } = input
  return (
    input.sourceMatchesFrame &&
    message.sessionId === input.sessionId &&
    message.projectId === input.projectId &&
    message.artifactId === input.artifactId &&
    message.versionId === input.versionId &&
    message.screenId === input.screenId
  )
}

function randomHex(bytes: number): string {
  const values = new Uint8Array(bytes)
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(values)
  } else {
    for (let index = 0; index < values.length; index += 1) {
      values[index] = Math.floor(Math.random() * 256)
    }
  }
  return Array.from(values, (value) => value.toString(16).padStart(2, '0')).join('')
}

export function createDesignEditSessionId(): string {
  return `design-edit-${randomHex(16)}`
}

function safeScriptJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
}

const LOCAL_FRAGMENT = /^#[^\s]+$/
const DATA_RESOURCE = /^(?:data:|blob:)/i

export interface PrepareDesignEditingHtmlInput {
  html: string
  sessionId: string
  screenId: string
  projectId: string
  artifactId: string
  versionId: string
}

/**
 * Builds a temporary editing-only copy of a canonical screen document.
 *
 * The canonical artifact HTML is never modified. The editing copy:
 * - strips arbitrary scripts, event handlers, frames/objects, base/link
 *   tags, meta refreshes, and external resource URLs;
 * - neutralises all navigation and form submission;
 * - keeps inline authored styles so the rendered frame stays faithful;
 * - injects a restrictive CSP and one trusted nonce bridge script that
 *   talks to the parent through validated postMessage payloads.
 *
 * The iframe itself is sandboxed with `allow-scripts` only (never
 * `allow-same-origin`), so the editing document runs in an opaque origin and
 * cannot reach the parent DOM, storage, or cookies.
 */
export function prepareDesignEditingHtml(input: PrepareDesignEditingHtmlInput): string {
  const trimmed = input.html.trim()
  if (!trimmed) return ''
  if (typeof DOMParser === 'undefined') {
    return '<!DOCTYPE html><html><head></head><body></body></html>'
  }

  const document = new DOMParser().parseFromString(trimmed, 'text/html')

  for (const element of Array.from(
    document.querySelectorAll('script, link, base, iframe, object, embed, frame, frameset'),
  )) {
    element.remove()
  }
  for (const meta of Array.from(document.querySelectorAll('meta'))) {
    const httpEquiv = meta.getAttribute('http-equiv')?.toLowerCase()
    if (httpEquiv === 'content-security-policy' || httpEquiv === 'refresh') meta.remove()
  }
  for (const element of Array.from(document.querySelectorAll('*'))) {
    for (const attribute of Array.from(element.attributes)) {
      const name = attribute.name.toLowerCase()
      if (
        name.startsWith('on') ||
        name === 'srcdoc' ||
        name === 'formaction' ||
        name === 'target' ||
        name === 'ping' ||
        name === 'contenteditable' ||
        name === 'autofocus' ||
        name === 'download'
      ) {
        element.removeAttribute(attribute.name)
      }
    }
  }
  for (const form of Array.from(document.querySelectorAll('form'))) {
    form.removeAttribute('action')
    form.removeAttribute('target')
    form.removeAttribute('method')
  }
  for (const anchor of Array.from(document.querySelectorAll('a, area'))) {
    const href = anchor.getAttribute('href')?.trim() ?? ''
    if (LOCAL_FRAGMENT.test(href)) {
      anchor.setAttribute('href', '#')
    } else {
      anchor.removeAttribute('href')
    }
    anchor.removeAttribute('download')
  }
  for (const element of Array.from(document.querySelectorAll('img, source, video, audio, track'))) {
    const src = element.getAttribute('src')?.trim() ?? ''
    if (src && !DATA_RESOURCE.test(src)) element.removeAttribute('src')
    element.removeAttribute('srcset')
    element.removeAttribute('poster')
  }

  const head = document.head
  const body = document.body ?? document.createElement('body')
  if (!document.body) document.documentElement.append(body)

  const nonce = randomHex(16)
  const csp = document.createElement('meta')
  csp.setAttribute('http-equiv', 'Content-Security-Policy')
  csp.setAttribute(
    'content',
    `default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; script-src 'nonce-${nonce}'; connect-src 'none'; form-action 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'`,
  )
  head.prepend(csp)

  const config = safeScriptJson({
    sessionId: input.sessionId,
    screenId: input.screenId,
    projectId: input.projectId,
    artifactId: input.artifactId,
    versionId: input.versionId,
    messageType: DESIGN_EDIT_MESSAGE_TYPE,
    commandType: DESIGN_EDIT_COMMAND_TYPE,
  })
  const script = document.createElement('script')
  script.setAttribute('nonce', nonce)
  script.setAttribute('data-specenter-bridge', '')
  script.textContent = editingBridgeScript(config)
  body.append(script)

  return `<!DOCTYPE html>\n${document.documentElement.outerHTML}`
}

function editingBridgeScript(configJson: string): string {
  return `(function(){
var C=${configJson};
if(window.__specenterDesignEditBridge)return;
window.__specenterDesignEditBridge=true;
var PROTECTED={html:1,head:1,body:1,script:1,style:1,meta:1,link:1,title:1,base:1,'#document':1};
var style=document.createElement('style');
style.setAttribute('data-specenter-bridge','');
style.textContent='[data-specenter-hover]{outline:1.5px solid rgba(59,130,246,0.55)!important;outline-offset:1px!important;cursor:pointer!important}[data-specenter-selected]{outline:2px solid rgb(37,99,235)!important;outline-offset:2px!important}[contenteditable="true"]{outline:2px dashed rgb(37,99,235)!important;outline-offset:2px!important;cursor:text!important;min-width:1ch}';
(document.head||document.documentElement).appendChild(style);
var selected=null,selectedInfo=null,hovered=null,editing=null;
function norm(v){return String(v==null?'':v).replace(/\\s+/g,' ').trim().slice(0,200)}
function attr(el,name){var v=el&&el.getAttribute?el.getAttribute(name):null;return v==null?'':v}
function textOf(el){
  var out='';
  function walk(node){
    for(var child=node.firstChild;child;child=child.nextSibling){
      if(child.nodeType===3){out+=child.nodeValue||'';}
      else if(child.nodeType===1){
        var tag=child.tagName.toLowerCase();
        if(tag==='script'||tag==='style')continue;
        walk(child);
      }
    }
  }
  if(el)walk(el);
  return out;
}
function hintOf(el){return attr(el,'aria-label')||attr(el,'alt')||attr(el,'title')||'';}
function signatureOf(el){return el.tagName.toLowerCase()+'|'+norm(textOf(el))+'|'+norm(hintOf(el));}
function pathOf(el){
  var path=[];var cur=el;
  while(cur&&cur.nodeType===1){
    if(cur===document.documentElement){path.unshift(0);break;}
    var parent=cur.parentElement;
    if(!parent)return null;
    var idx=Array.prototype.indexOf.call(parent.children,cur);
    if(idx<0)return null;
    path.unshift(idx);
    cur=parent;
  }
  if(path.length===0)return null;
  return path;
}
function collectTextNodes(root){
  var arr=[];
  function walk(node){
    for(var child=node.firstChild;child;child=child.nextSibling){
      if(child.nodeType===3){
        if((child.nodeValue||'').replace(/\\s+/g,' ').trim().length>0)arr.push(child);
      }else if(child.nodeType===1){
        var tag=child.tagName.toLowerCase();
        if(tag==='script'||tag==='style'||tag==='svg'||tag==='title')continue;
        walk(child);
      }
    }
  }
  if(root)walk(root);
  return arr;
}
function canEditPlain(el){
  if(!el||el.nodeType!==1)return false;
  if(PROTECTED[el.tagName.toLowerCase()])return false;
  if(collectTextNodes(el).length===0)return false;
  for(var c=el.firstChild;c;c=c.nextSibling){
    if(c.nodeType===1&&c.tagName.toLowerCase()!=='br')return false;
  }
  return true;
}
function isTextEditable(el){
  if(!el||el.nodeType!==1)return false;
  if(PROTECTED[el.tagName.toLowerCase()])return false;
  if(canEditPlain(el))return true;
  return collectTextNodes(el).length===1;
}
function rectOf(el){
  var r=el.getBoundingClientRect();
  return {left:r.left,top:r.top,width:r.width,height:r.height};
}
function kindOf(el){
  var tag=el.tagName.toLowerCase();
  if(/^h[1-6]$/.test(tag))return 'heading';
  if(tag==='p')return 'paragraph';
  if(tag==='button')return 'button';
  if(tag==='a')return 'link';
  if(tag==='label')return 'label';
  if(tag==='input'||tag==='select'||tag==='textarea')return 'input';
  if(tag==='img'||tag==='svg')return 'image';
  var cls=' '+attr(el,'class').toLowerCase()+' ';
  if(tag==='article'||cls.indexOf(' card ')>-1)return 'card';
  if(tag==='section'||tag==='aside'||tag==='main'||tag==='nav'||tag==='header'||tag==='footer'||tag==='form'||tag==='table'||tag==='tr'||tag==='div')return 'container';
  return 'element';
}
function labelOf(el,kind){
  var label=attr(el,'aria-label')||attr(el,'alt')||attr(el,'title');
  if(!label&&(kind==='card'||kind==='container')){
    var heading=el.querySelector&&el.querySelector('h1,h2,h3,h4,h5,h6');
    if(heading)label=norm(textOf(heading));
  }
  if(!label)label=norm(textOf(el));
  if(!label)label=el.tagName.toLowerCase();
  return label.slice(0,32);
}
function describe(el){
  var path=pathOf(el)||[];
  var kind=kindOf(el);
  return {
    elementId:attr(el,'data-design-id')||null,
    path:path,
    tag:el.tagName.toLowerCase(),
    signature:signatureOf(el),
    label:labelOf(el,kind),
    kind:kind,
    textEditable:isTextEditable(el),
    rect:rectOf(el)
  };
}
function targetFields(info){
  return {elementId:info.elementId,path:info.path,tag:info.tag,signature:info.signature};
}
function send(event,extra){
  var payload={type:C.messageType,sessionId:C.sessionId,screenId:C.screenId,projectId:C.projectId,artifactId:C.artifactId,versionId:C.versionId,event:event};
  if(extra){for(var key in extra){if(Object.prototype.hasOwnProperty.call(extra,key))payload[key]=extra[key];}}
  try{parent.postMessage(payload,'*');}catch(e){}
}
function resolveTarget(node){
  if(!node)return null;
  if(node.nodeType!==1)node=node.parentElement;
  if(!node||node.nodeType!==1)return null;
  if(node.closest&&node.closest('[data-specenter-bridge],script,style,link,meta,base,title,iframe,object,embed'))return null;
  if(node===document.body||node===document.documentElement)return null;
  var interactive=node.closest&&node.closest('button,a,label,input,select,textarea');
  if(interactive&&interactive!==document.body&&interactive!==document.documentElement)return interactive;
  var textEl=node.closest&&node.closest('h1,h2,h3,h4,h5,h6,p,li,td,th,figcaption,blockquote');
  if(textEl&&textEl!==document.body)return textEl;
  var svg=node.closest&&node.closest('svg');
  if(svg){
    var svgCard=svg.closest('article,[class~="card"]');
    if(svgCard)return svgCard;
    return svg;
  }
  var img=node.closest&&node.closest('img');
  if(img){
    var imgCard=img.closest('article,[class~="card"]');
    if(imgCard)return imgCard;
    return img;
  }
  var card=node.closest&&node.closest('article,[class~="card"],[class*="card"]');
  if(card&&card!==document.body&&card!==document.documentElement)return card;
  var semantic=node.closest&&node.closest('[role],section,aside,main,nav,header,footer,form,table,tr,[id],[class*="grid"],[class*="panel"],[class*="banner"],[class*="summary"],[class*="list"],[class*="nav"],[class*="hero"],[class*="page"],[class*="shell"]');
  if(semantic&&semantic!==document.body&&semantic!==document.documentElement)return semantic;
  return null;
}
function clearHover(){
  if(hovered){hovered.removeAttribute('data-specenter-hover');hovered=null;}
}
function clearSelectionAttr(){
  if(selected)selected.removeAttribute('data-specenter-selected');
}
function clearSelection(){
  clearSelectionAttr();clearHover();selected=null;selectedInfo=null;
}
function selectTarget(target){
  if(target===selected&&selectedInfo){selectedInfo=describe(target);send('select',{element:selectedInfo});return;}
  clearSelectionAttr();clearHover();
  selected=target;
  selectedInfo=describe(target);
  selected.setAttribute('data-specenter-selected','true');
  send('select',{element:selectedInfo});
}
function sendRect(){
  if(!selected||!selectedInfo)return;
  selectedInfo.rect=rectOf(selected);
  send('rect',{rect:selectedInfo.rect});
}
function readEditableText(host){
  var out='';
  function walk(node){
    for(var child=node.firstChild;child;child=child.nextSibling){
      if(child.nodeType===3){out+=child.nodeValue||'';}
      else if(child.nodeType===1){
        var tag=child.tagName.toLowerCase();
        if(tag==='script'||tag==='style')continue;
        if(tag==='br'){out+='\\n';continue;}
        var block=(tag==='div'||tag==='p'||tag==='li'||tag==='tr');
        if(block&&out&&out.charAt(out.length-1)!=='\\n')out+='\\n';
        walk(child);
      }
    }
  }
  walk(host);
  return out.replace(/\\u00a0/g,' ').replace(/\\r/g,'').replace(/[ \\t]+\\n/g,'\\n').replace(/\\n{3,}/g,'\\n\\n').trim();
}
function placeCaretEnd(host){
  try{
    var range=document.createRange();
    range.selectNodeContents(host);
    range.collapse(false);
    var sel=window.getSelection();
    if(sel){sel.removeAllRanges();sel.addRange(range);}
  }catch(e){}
}
function cleanupEditingHost(){
  if(!editing)return;
  var host=editing.host;
  try{host.removeEventListener('keydown',hostKeyDown);host.removeEventListener('blur',hostBlur);}catch(e){}
  try{host.removeAttribute('contenteditable');host.removeAttribute('spellcheck');}catch(e){}
}
function finishEditing(){
  cleanupEditingHost();
  editing=null;
}
function cancelTextEdit(){
  if(!editing)return;
  var current=editing;
  current.cancelling=true;
  try{current.host.innerHTML=current.originalHtml;}catch(e){}
  cleanupEditingHost();
  editing=null;
  if(selected){selectedInfo=describe(selected);send('select',{element:selectedInfo});}
  send('text-cancel');
}
function commitTextEdit(){
  if(!editing||editing.awaiting)return;
  var text=readEditableText(editing.host);
  if(text===editing.originalText){
    finishEditing();
    send('text-cancel');
    if(selected){selectedInfo=describe(selected);send('select',{element:selectedInfo});}
    return;
  }
  editing.awaiting=true;
  editing.pendingText=text;
  send('text-commit',{target:targetFields(editing.info),label:editing.info.label,text:text});
}
function hostKeyDown(event){
  if(!editing||event.target!==editing.host)return;
  if(event.key==='Escape'){
    event.preventDefault();event.stopPropagation();
    cancelTextEdit();
    return;
  }
  if(event.key==='Enter'){
    var tag=editing.target.tagName.toLowerCase();
    var multiline=(tag==='p'||tag==='blockquote'||tag==='td'||tag==='th'||tag==='li'||tag==='div');
    if(!multiline){
      event.preventDefault();
      commitTextEdit();
      return;
    }
    if(event.metaKey||event.ctrlKey){
      event.preventDefault();
      commitTextEdit();
      return;
    }
  }
}
function hostBlur(){
  if(!editing||editing.cancelling||editing.awaiting)return;
  var host=editing.host;
  window.setTimeout(function(){
    if(!editing||editing.host!==host||editing.awaiting||editing.cancelling)return;
    if(document.activeElement===host)return;
    // Blur within the frame commits the edit; focus leaving the frame (for
    // example, switching canvas tools or moving to the assistant) cancels it
    // so tool switches follow one deterministic cancel rule.
    if(typeof document.hasFocus==='function'&&!document.hasFocus()){
      cancelTextEdit();
      return;
    }
    commitTextEdit();
  },0);
}
function beginTextEdit(){
  if(!selected||!selectedInfo)return;
  if(!isTextEditable(selected))return;
  if(editing){if(editing.target===selected)return;cancelTextEdit();}
  var texts=collectTextNodes(selected);
  var host=null;
  if(canEditPlain(selected))host=selected;
  else if(texts.length===1)host=texts[0].parentElement;
  if(!host||PROTECTED[host.tagName.toLowerCase()])return;
  editing={
    target:selected,
    host:host,
    info:selectedInfo,
    originalHtml:host.innerHTML,
    originalText:readEditableText(host),
    awaiting:false,
    cancelling:false
  };
  host.setAttribute('contenteditable','true');
  host.setAttribute('spellcheck','false');
  host.addEventListener('keydown',hostKeyDown);
  host.addEventListener('blur',hostBlur);
  try{host.focus();placeCaretEnd(host);}catch(e){}
  send('text-start',{element:targetFields(selectedInfo),label:selectedInfo.label});
}
document.addEventListener('click',function(event){
  var node=event.target;
  if(node&&node.closest&&node.closest('a,area,form,button[type="submit"],input[type="submit"]')){event.preventDefault();}
  if(editing){
    if(editing.host===node||editing.host.contains(node))return;
    event.preventDefault();event.stopPropagation();
    commitTextEdit();
    return;
  }
  var target=resolveTarget(node);
  if(!target){
    if(selected||selectedInfo){clearSelection();send('clear');}
    return;
  }
  event.preventDefault();event.stopPropagation();
  selectTarget(target);
},true);
document.addEventListener('dblclick',function(event){
  if(editing)return;
  var target=resolveTarget(event.target);
  if(!target)return;
  event.preventDefault();event.stopPropagation();
  selectTarget(target);
  if(isTextEditable(target))beginTextEdit();
},true);
document.addEventListener('submit',function(event){event.preventDefault();},true);
document.addEventListener('keydown',function(event){
  if(event.key!=='Escape')return;
  if(editing){
    event.preventDefault();event.stopPropagation();
    cancelTextEdit();
    return;
  }
  if(selected||selectedInfo){
    event.preventDefault();event.stopPropagation();
    clearSelection();
    send('clear');
    return;
  }
  event.preventDefault();event.stopPropagation();
  send('escape');
},true);
document.addEventListener('pointerover',function(event){
  if(editing)return;
  var target=resolveTarget(event.target);
  if(target===hovered)return;
  clearHover();
  if(target&&target!==selected){hovered=target;hovered.setAttribute('data-specenter-hover','true');}
});
window.addEventListener('scroll',function(){sendRect();},true);
window.addEventListener('resize',function(){sendRect();});
window.addEventListener('message',function(event){
  if(event.source!==parent)return;
  var data=event.data;
  if(!data||data.type!==C.commandType||data.sessionId!==C.sessionId||data.screenId!==C.screenId)return;
  if(data.command==='begin-text'){
    beginTextEdit();
  }else if(data.command==='cancel-text'){
    if(editing)cancelTextEdit();
  }else if(data.command==='clear-selection'){
    if(editing)cancelTextEdit();
    clearSelection();
  }else if(data.command==='text-commit-failed'){
    if(editing&&editing.awaiting){
      editing.awaiting=false;
      try{editing.host.focus();}catch(e){}
    }
  }
});
})();`
}
