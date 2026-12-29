/**
 * En enkel side som ligner på en klubbs nettside, for å prøve påmelding og betaling utenfor appen. Bare testklubbene.
 * Siden bruker de samme skriptene som klubbene limer inn (public/turneringer.js og public/betaling.js).
 */
const CLUBS: Record<string, string> = { "golf-test": "Golf Test", "haugaland-test": "Haugaland Golfklubb Test" };
const API = "https://mwbhevrybjlhzgsyrrwy.supabase.co/rest/v1/rpc/";
const KEY = "sb_publishable_Zm8PP9Wio3pFpbD3ky9ZMA_h8gMihRf"; // offentlig nøkkel, som i turneringer.js

export function GET(req: Request): Response {
  const wanted = new URL(req.url).searchParams.get("klubb") ?? "";
  const slug = Object.hasOwn(CLUBS, wanted) ? wanted : "golf-test";
  // Lokal prøving mot en egen database. Aldri satt i drift.
  const api = process.env.PROVE_API || API;
  const pay = process.env.PROVE_BETALING ? ` data-betaling="${process.env.PROVE_BETALING}"` : "";
  const html = `<!doctype html><html lang="nb"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Prøveside · ${CLUBS[slug]}</title>
<style>body{margin:0;font:17px/1.55 Georgia,serif;color:#1c2a22;background:#f7f5f0}header{background:#1f5a3d;color:#fff;padding:20px 24px;font-size:21px}header small{display:block;font:14px system-ui;opacity:.85}main{max-width:760px;margin:0 auto;padding:32px 20px 120px}h1{font-size:34px;margin:0 0 20px}h2{font-size:27px;margin:44px 0 16px}form{display:grid;gap:12px;background:#fff;border:1px solid rgba(0,0,0,.14);border-radius:16px;padding:20px;margin-bottom:16px}h3{margin:0;font-size:21px}label{display:grid;gap:4px;font-weight:600;font-size:15px}input{font:inherit;font-size:16px;padding:11px 13px;border:1px solid rgba(0,0,0,.3);border-radius:10px}button{font:inherit;font-weight:600;min-height:46px;padding:0 22px;border:0;border-radius:999px;background:#1f5a3d;color:#fff;justify-self:start;cursor:pointer}button[disabled]{opacity:.55}p{margin:0}.err{color:#a3271c;font-weight:600}</style></head>
<body><header>${CLUBS[slug]}<small>Prøveside. Slik ser det ut på en vanlig nettside, utenfor Clubkey-appen.</small></header><main><h1>Turneringer</h1>
<script src="/turneringer.js" data-klubb="${slug}" data-api="${api}"${pay}></script>
<h2>Kurs</h2><div id="kurs"></div>
<script src="/betaling.js" data-klubb="${slug}"${pay}></script>
<script>
const slug=${JSON.stringify(slug)},rpc=(fn,a)=>fetch(${JSON.stringify(api)}+fn,{method:"POST",headers:{"content-type":"application/json",apikey:${JSON.stringify(KEY)}},body:JSON.stringify(a)}).then(r=>r.json());
const el=(t,p={},...k)=>{const e=Object.assign(document.createElement(t),p);e.append(...k);return e};
rpc("public_get_courses",{p_slug:slug}).then(list=>{
  for(const k of (Array.isArray(list)?list:[]).filter(k=>k.title&&k.status!=="draft")){
    const input=(name,label,type="text")=>el("label",{},label,el("input",{name,type,required:true}));
    const err=el("p",{className:"err"}),send=el("button",{textContent:"Meld meg på"});
    const f=el("form",{},el("h3",{textContent:k.title}),el("p",{textContent:k.price?k.price.toLocaleString("nb-NO")+" kr":"Gratis"}),input("navn","Navn"),input("telefon","Mobil","tel"),input("epost","E-post","email"),err,send);
    f.addEventListener("submit",async e=>{e.preventDefault();send.disabled=true;err.textContent="";
      const v=Object.fromEntries(new FormData(f)),r=await rpc("public_golf_kurs_paamelding",{p_slug:slug,p_kurs:k.id,p_navn:v.navn,p_telefon:v.telefon,p_epost:v.epost}).catch(()=>({}));
      if(!r.ok){err.textContent=r.error||"Noe gikk galt. Prøv igjen.";send.disabled=false;return}
      const ok=el("p",{textContent:"Du er påmeldt."});if(!r.kort)return f.replaceChildren(ok);
      const pay=el("button",{type:"button",textContent:"Betal nå"});pay.onclick=async()=>{pay.disabled=true;const s=await ClubkeyBetaling.betal({kurs:r.id});if(!s.ok){err.textContent=s.error;pay.disabled=false}};
      f.replaceChildren(ok,pay,err)});
    document.getElementById("kurs").append(f)}
});
</script></main></body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "x-robots-tag": "noindex", "cache-control": "no-store" } });
}
