const CODE = 'SMOKKEL27';
const MAX_ENTRIES = 500;
const kinds = ['knal', 'secret', 'suspect', 'wish'];
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const json = (body,status=200) => Response.json(body,{status,headers:{
  'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'
}});
const fail = (message,status=400) => json({error:message},status);
const clean = (value,max) => {
  if(typeof value !== 'string') return '';
  const trimmed=value.trim();
  if(trimmed.length>max) throw new Error('invoer te lang');
  return trimmed;
};
async function readBody(request){
  if(!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) throw new Error('ongeldig formaat');
  const reader=request.body?.getReader();
  if(!reader) throw new Error('leeg verzoek');
  const decoder=new TextDecoder();
  let total=0,txt='';
  while(true){
    const {value,done}=await reader.read();
    if(done) break;
    total+=value.byteLength;
    if(total>8192){ await reader.cancel(); throw new Error('te groot'); }
    txt+=decoder.decode(value,{stream:true});
  }
  txt+=decoder.decode();
  const data=JSON.parse(txt);
  if(!data || typeof data!=='object' || Array.isArray(data)) throw new Error('ongeldig formaat');
  return data;
}
// The original reactions table has a three-value CHECK. Keep its rows intact.
let initialized;
async function ensureSuspects(db){
  if(initialized)return;
  await db.prepare(`CREATE TABLE IF NOT EXISTS suspect_reactions (
    declaration_id INTEGER NOT NULL REFERENCES declarations(id) ON DELETE CASCADE,
    participant TEXT NOT NULL, PRIMARY KEY(declaration_id,participant)
  )`).run();
  initialized=true;
}
async function register(db,participant){
  // The participant token is never included in the public response.
  const [list,reactions,own]=await db.batch([
    db.prepare(`SELECT id,codename,message,wish,country,city,vote,created_at,updated_at
                 FROM declarations ORDER BY updated_at DESC,id DESC LIMIT ${MAX_ENTRIES}`),
    db.prepare(`SELECT r.declaration_id,r.kind,COUNT(*) AS total,
                  MAX(CASE WHEN r.participant=? THEN 1 ELSE 0 END) AS mine
                FROM (SELECT declaration_id,participant,kind FROM reactions
                      UNION ALL SELECT declaration_id,participant,'suspect' AS kind FROM suspect_reactions) r
                JOIN declarations d ON d.id=r.declaration_id AND d.participant<>r.participant
                GROUP BY r.declaration_id,r.kind`).bind(participant),
    db.prepare(`SELECT id,codename,message,wish,country,city,vote
                  FROM declarations WHERE participant=?`).bind(participant)
  ]);
  const entries=list.results.map(item=>({...item,reactions:{knal:0,secret:0,suspect:0,wish:0},myReaction:null}));
  const map=new Map(entries.map(e=>[e.id,e]));
  for(const r of reactions.results){
    const e=map.get(r.declaration_id);
    if(e && kinds.includes(r.kind)){ e.reactions[r.kind]=r.total; if(r.mine)e.myReaction=r.kind; }
  }
  return json({entries,own:own.results[0]??null});
}
export default {
  async fetch(request,env){
    const url=new URL(request.url);
    if(!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    if((request.headers.get('x-dossier-code')||'').trim().toUpperCase()!==CODE)
      return fail('ONGEAUTORISEERDE DOSSIERTOEGANG',401);
    const participant=request.headers.get('x-participant')||'';
    if(!uuid.test(participant))return fail('Ongeldige sessie.',400);
    if(request.method!=='GET'){
      const origin=request.headers.get('origin');
      if(origin && origin!==url.origin)return fail('Ongeldige oorsprong.',403);
    }
    if(!env.DB)return fail('Register nog niet gekoppeld.',503);
    try{
      await ensureSuspects(env.DB);
      if(url.pathname==='/api/register' && request.method==='GET') return await register(env.DB,participant);
      if(url.pathname==='/api/register' && request.method==='DELETE'){await env.DB.batch([env.DB.prepare('DELETE FROM suspect_reactions WHERE participant=?').bind(participant),env.DB.prepare('DELETE FROM reactions WHERE participant=?').bind(participant),env.DB.prepare('DELETE FROM declarations WHERE participant=?').bind(participant)]);return await register(env.DB,participant);}
      if(url.pathname==='/api/register' && request.method==='POST'){
        let d;
        try{
          const body=await readBody(request);
          d={codename:clean(body.codename,40),message:clean(body.message,500),wish:clean(body.wish,240),
             country:clean(body.country,8),city:clean(body.city,60),vote:clean(body.vote,16)};
        }catch{return fail('Ongeldige invoer of te veel tekens.');}
        if(!d.codename || (!d.message&&!d.wish&&!d.vote))return fail('Geef een codenaam en minstens één verklaring, wens of antwoord op de schuldvraag op.');
        if(!['','BE','NL','OTHER'].includes(d.country)||!['','not-guilty','guilty','silent'].includes(d.vote))
          return fail('Ongeldige keuze.');
        if(d.city&&!d.country)return fail('Kies ook een land voor uw plaatsnaam.');
        if(d.country==='')d.city='';
        // A single editable declaration per browser; bounded database size.
        const now=Date.now();
        const result=await env.DB.prepare(`
          INSERT INTO declarations(participant,codename,message,wish,country,city,vote,created_at,updated_at)
          SELECT ?,?,?,?,?,?,?,?,?
          WHERE (SELECT COUNT(*) FROM declarations)<${MAX_ENTRIES}
             OR EXISTS(SELECT 1 FROM declarations WHERE participant=?)
          ON CONFLICT(participant) DO UPDATE SET codename=excluded.codename,message=excluded.message,
            wish=excluded.wish,country=excluded.country,city=excluded.city,vote=excluded.vote,updated_at=excluded.updated_at
          WHERE declarations.updated_at <= excluded.updated_at-5000
        `).bind(participant,d.codename,d.message,d.wish,d.country,d.city,d.vote,now,now,participant).run();
        if(!result.meta.changes)return fail('Register vol of zojuist gewijzigd. Probeer over enkele seconden opnieuw.',429);
        return await register(env.DB,participant);
      }
      if(url.pathname==='/api/reaction' && request.method==='POST'){
        let body;
        try{body=await readBody(request);}catch{return fail('Ongeldige invoer.');}
        const id=body.id, kind=body.kind;
        if(!Number.isSafeInteger(id)||id<1||!(kind===null||kinds.includes(kind)))return fail('Ongeldige reactie.');
        const own=await env.DB.prepare('SELECT id FROM declarations WHERE participant=?').bind(participant).first();
        if(!own)return fail('Leg eerst uw eigen verklaring af om te reageren.',403);
        if(own.id===id)return fail('U kunt alleen reageren op anderen.',403);
        const target=await env.DB.prepare('SELECT id FROM declarations WHERE id=?').bind(id).first();
        if(!target)return fail('Verklaring niet gevonden.',404);
        // Switch or retract in one atomic D1 batch, including switches between tables.
        const changes=[
          env.DB.prepare('DELETE FROM reactions WHERE declaration_id=? AND participant=?').bind(id,participant),
          env.DB.prepare('DELETE FROM suspect_reactions WHERE declaration_id=? AND participant=?').bind(id,participant)
        ];
        if(kind==='suspect')changes.push(env.DB.prepare(
          'INSERT INTO suspect_reactions(declaration_id,participant) VALUES(?,?)').bind(id,participant));
        else if(kind!==null)changes.push(env.DB.prepare(
          'INSERT INTO reactions(declaration_id,participant,kind) VALUES(?,?,?)').bind(id,participant,kind));
        await env.DB.batch(changes);
        return await register(env.DB,participant);
      }
      return fail('Onbekend dossierverzoek.',404);
    }catch(error){
      console.error('Register operation failed',error instanceof Error?error.message:'Unknown error');
      return fail('Register tijdelijk niet bereikbaar. Probeer later opnieuw.',503);
    }
  }
};
