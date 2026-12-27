import test from 'node:test';import assert from 'node:assert/strict';
import {proxyWiki} from '../cloudflare/worker.mjs';
test('public path proxy never forwards auth, cookie or query',async()=>{let hit;const fetchImpl=async(url,opts)=>{hit={url,opts};return new Response('ok',{headers:{'content-type':'text/html','set-cookie':'bad=1'}})};
const result=await proxyWiki(new Request('https://mc-carrot.party/wiki/rules?lang=en',{headers:{Cookie:'private',Authorization:'Bearer private'}}),{WIKI_PAGES_ORIGIN:'https://example.github.io/carrot-wiki'},fetchImpl);
assert.equal(result.status,200);assert.equal(hit.url,'https://example.github.io/carrot-wiki/wiki/rules');assert.equal(new Headers(hit.opts.headers).get('cookie'),null);assert.equal(result.headers.get('set-cookie'),null)});
test('only public wiki route and HTTPS configured Pages host; rewrite only same origin redirect',async()=>{const env={WIKI_PAGES_ORIGIN:'https://example.github.io/carrot-wiki'};
assert.equal((await proxyWiki(new Request('https://mc-carrot.party/api/session'),env,()=>{throw Error('called')})).status,404);
assert.equal((await proxyWiki(new Request('https://mc-carrot.party/wiki/rules',{method:'POST'}),env,()=>{throw Error('called')})).status,405);
const ok=await proxyWiki(new Request('https://mc-carrot.party/wiki/rules'),env,async()=>new Response(null,{status:301,headers:{Location:'https://example.github.io/carrot-wiki/wiki/rules/'}}));
assert.equal(ok.headers.get('location'),'https://mc-carrot.party/wiki/rules/');
const bad=await proxyWiki(new Request('https://mc-carrot.party/wiki/rules'),env,async()=>new Response(null,{status:302,headers:{Location:'https://evil.example/'}}));
assert.equal(bad.status,502);
});

test('Cloudflare default handler ignores ExecutionContext as fetch function',async()=>{const {default: worker}=await import('../cloudflare/worker.mjs');const original=globalThis.fetch;globalThis.fetch=async()=>new Response('live');try{const result=await worker.fetch(new Request('https://mc-carrot.party/wiki/rules'),{WIKI_PAGES_ORIGIN:'https://example.github.io/carrot-wiki'},{});assert.equal(result.status,200);assert.equal(await result.text(),'live')}finally{globalThis.fetch=original}});


test('Wiki permits HTTPS Markdown images while keeping external scripts and connections blocked',async()=>{
 const result=await proxyWiki(new Request('https://mc-carrot.party/wiki/'),{WIKI_PAGES_ORIGIN:'https://example.github.io'},async()=>new Response('ok'));
 const csp=result.headers.get('Content-Security-Policy');
 assert.match(csp,/img-src 'self' data: https:;/);
 assert.match(csp,/script-src 'self'; style-src 'self';/);
 assert.match(csp,/connect-src 'self';/);
 assert.equal(result.headers.get('Referrer-Policy'),'no-referrer');
});