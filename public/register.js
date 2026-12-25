(() => {
  'use strict';
  const byId=id=>document.getElementById(id);
  const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
  const votes={'not-guilty':'Onschuldig','guilty':'Schuldig','silent':'Zwijgrecht'};
  const countries={BE:'België',NL:'Nederland',OTHER:'Overig','':'Niet bekendgemaakt'};
  const reactionLabels={knal:'💥 Knaller',secret:'🤝 Alibi',suspect:'👀 Verdacht',wish:'🥂 Proost'};
  const storageKey='knalkaart-register-2027-id';
  let participant;
  try {
    participant=localStorage.getItem(storageKey);
    if(!/^[a-f0-9-]{36}$/i.test(participant||'')){
      participant=crypto.randomUUID();localStorage.setItem(storageKey,participant);
    }
  } catch { participant=crypto.randomUUID(); }
  let epoch=0,controller=null,busy=false;
  const open=()=>!byId('registerArea').hidden;
  function setStatus(message,error=false){
    const s=byId('regStatus');s.textContent=message;s.classList.toggle('is-error',error);
  }
  async function api(path,method='GET',body){
    const headers={'X-Dossier-Code':DOSSIERCODE,'X-Participant':participant};
    if(body!==undefined)headers['Content-Type']='application/json';
    const response=await fetch(path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),
      signal:controller?.signal,cache:'no-store'});
    let data;
    try{data=await response.json();}catch{throw new Error('Dossierregister niet bereikbaar. Controleer de installatie.');}
    if(!response.ok)throw new Error(data.error||'Dossierregister tijdelijk niet bereikbaar.');
    return data;
  }
  const dateFormatter=new Intl.DateTimeFormat('nl-BE',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Brussels'});
  function renderEntries(entries,own){
    const wrap=byId('entryList');wrap.replaceChildren();
    if(!entries.length){wrap.append(el('div','reg-empty','Nog geen verklaringen. U kunt de eerste medeplichtige zijn.'));return;}
    for(const entry of entries){
      const card=el('article','reg-entry');
      const top=el('div','entry-meta');
      top.append(el('span','entry-name',entry.codename),el('span','entry-id','VERKLARING '+String(entry.id).padStart(3,'0')));
      card.append(top);
      const meta=[dateFormatter.format(new Date(entry.updated_at))];
      if(entry.country)meta.push((entry.city?entry.city+' · ':'')+(countries[entry.country]||'Overig'));
      if(entry.vote)meta.push(votes[entry.vote]);
      card.append(el('p','entry-sub',meta.join('  /  ')));
      if(entry.message)card.append(el('p','entry-text',entry.message));
      if(entry.wish){const wish=el('div','entry-wish');wish.append(el('span','', 'WENS VOOR 2027'),el('p','',entry.wish));card.append(wish);}
      const isOwn=own?.id===entry.id;
      const canReact=Boolean(own)&&!isOwn;
      const actions=el('div',isOwn?'entry-reactions received':'entry-reactions');
      actions.setAttribute('role','group');
      actions.setAttribute('aria-label',isOwn?'Ontvangen reacties op uw verklaring':'Reacties op deze verklaring');
      for(const [kind,label] of Object.entries(reactionLabels)){
        const button=el('button','reaction',label+' ');
        button.append(el('span','reaction-count',String(entry.reactions[kind]||0)));
        button.type='button';
        button.disabled=!canReact;
        if(canReact){
          button.setAttribute('aria-pressed',String(entry.myReaction===kind));
          button.addEventListener('click',()=>run(()=>api('/api/reaction','POST',{id:entry.id,kind:entry.myReaction===kind?null:kind})));
        }
        actions.append(button);
      }
      card.append(actions);
  
      wrap.append(card);
    }
  }
  function renderVotes(entries){
    const wrap=byId('voteResults');wrap.replaceChildren();
    const total=entries.filter(e=>e.vote).length;
    for(const [key,label] of Object.entries(votes)){
      const n=entries.filter(e=>e.vote===key).length;
      const row=el('div','vote-row');
      row.append(el('span','',label),el('span','',String(n)));
      const track=el('div','vote-track');const fill=el('div','vote-fill');fill.style.width=(total?100*n/total:0)+'%';track.append(fill);row.append(track);wrap.append(row);
    }
  }
  // Schematic locally drawn country outlines and city-level approximate centroids.
  // Unknown cities are still listed; they are not plotted at an invented position.
  const places={
    BE:{geel:[4.99,51.16],'baarle-hertog':[4.9314,51.4419],antwerpen:[4.40,51.22],herentals:[4.83,51.18],brussel:[4.35,50.85],gent:[3.72,51.05],brugge:[3.22,51.21],leuven:[4.70,50.88],hasselt:[5.33,50.93],turnhout:[4.94,51.32],beringen:[5.22,51.05],tessenderlo:[5.09,51.06],'tessenderlo - ham':[5.12,51.07],'tessenderlo-ham':[5.12,51.07],'dilsen - stokkem':[5.72,51.03],'dilsen-stokkem':[5.72,51.03],wiekevorst:[4.79,51.11],nijlen:[4.67,51.16],mechelen:[4.48,51.03],luik:[5.57,50.63],genk:[5.50,50.97],oostende:[2.92,51.23],kortrijk:[3.27,50.83]},
    NL:{dongen:[4.9389,51.6267],'baarle-nassau':[4.9292,51.4436],amsterdam:[4.90,52.37],rotterdam:[4.48,51.92],utrecht:[5.12,52.09],tilburg:[5.09,51.56],eindhoven:[5.48,51.44],groningen:[6.57,53.22],assen:[6.56,52.99],emmen:[6.91,52.78],elburg:[5.84,52.45],paterswolde:[6.56,53.14],oldeholtpade:[6.03,52.89],veenhuizen:[6.39,53.04],zwolle:[6.09,52.52],leeuwarden:[5.80,53.20],breda:[4.78,51.59],maastricht:[5.69,50.85],nijmegen:[5.86,51.84],'den haag':[4.30,52.07],arnhem:[5.90,51.98],apeldoorn:[5.97,52.21],heerenveen:[5.92,52.96],nunspeet:[5.79,52.38]}
  };
  const be=[[2.55,51.08],[3.36,51.37],[3.82,51.35],[4.30,51.36],[4.82,51.47],[5.15,51.35],[5.83,51.15],[5.75,50.8],[6.40,50.32],[6.10,50.13],[5.80,49.52],[5.15,49.68],[4.80,50.10],[4.25,49.98],[3.65,50.35],[3.10,50.77],[2.55,51.08]];
  const nl=[[3.36,51.37],[3.57,51.53],[3.98,51.67],[3.97,51.96],[4.44,52.23],[4.73,52.90],[5.00,53.15],[5.56,53.37],[6.09,53.48],[6.94,53.46],[7.20,53.24],[7.05,52.64],[6.72,52.56],[7.06,52.25],[6.72,51.84],[6.20,51.82],[6.20,51.33],[5.89,50.78],[5.69,50.75],[5.75,50.97],[5.83,51.15],[5.15,51.35],[4.82,51.47],[4.30,51.36],[3.82,51.35],[3.36,51.37]];
  const ns='http://www.w3.org/2000/svg';
  function svgNode(tag,attrs){const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n;}
  function project(p){return [24+(p[0]-2.35)*68,18+(53.65-p[1])*65];}
  function renderRegion(entries){
    const map=byId('regionMap'), list=byId('regionList');map.replaceChildren();list.replaceChildren();
    const grouped=new Map();
    for(const entry of entries){
      if(!entry.country)continue;
      const city=entry.city.trim(), key=entry.country+'|'+city.toLocaleLowerCase('nl');
      const group=grouped.get(key)||{country:entry.country,city,count:0};
      group.count++;grouped.set(key,group);
    }
    const svg=svgNode('svg',{viewBox:'0 0 385 300',role:'img','aria-label':'Schematisch operatiegebied België en Nederland'});
    for(const shape of [be,nl])svg.append(svgNode('polygon',{points:shape.map(p=>project(p).join(',')).join(' '),fill:'#20392d',stroke:'#789a81','stroke-width':1.2}));
    for(const [label,p] of [['BE',[4.12,50.44]],['NL',[5.21,52.56]]]){
      const [x,y]=project(p), t=svgNode('text',{x,y,fill:'#98ad9d','font-size':15,'font-family':'monospace','text-anchor':'middle'});t.textContent=label;svg.append(t);
    }
    const sorted=[...grouped.values()].sort((a,b)=>b.count-a.count||a.city.localeCompare(b.city,'nl'));
    for(const item of sorted){
      const label=(item.city?item.city+' · ':'')+(countries[item.country]||'Overig')+' ('+item.count+')';
      list.append(el('span','region-chip',label));
      const cityKey=item.city.toLocaleLowerCase('nl');
      const countryPlaces=places[item.country];
      const coord=countryPlaces&&Object.hasOwn(countryPlaces,cityKey)?countryPlaces[cityKey]:null;
      if(!coord)continue;
      const [x,y]=project(coord);
      const dot=svgNode('circle',{cx:x,cy:y,r:Math.min(11,4+Math.sqrt(item.count)*2),fill:'#a4d5b6',stroke:'#0b1413','stroke-width':1.6});
      const title=svgNode('title',{});title.textContent=label;dot.append(title);svg.append(dot);
    }
    map.append(svg);
    if(!grouped.size)list.append(el('span','reg-note','Nog geen plaatsen gedeeld.'));
  }
  const withdraw=el('button','reaction','Verklaring intrekken');
  withdraw.type='button';withdraw.hidden=true;
  withdraw.style.cssText='display:none;margin-top:12px;color:#e49a9a;border:1px solid #945454;padding:10px;width:100%;';
  byId('submitReg').after(withdraw);
  withdraw.addEventListener('click',()=>{
    if(busy||!confirm('Uw verklaring en reacties worden definitief verwijderd. Wilt u doorgaan?'))return;
    run(()=>api('/api/register','DELETE'),{prefill:true,success:'VERKLARING INGETROKKEN · Uw dossier is verwijderd.'});
  });
  // The copy is made only from the most recent saved declaration.
  const copyButton=el('button','primary','Afschrift opvragen');
  copyButton.type='button';
  copyButton.hidden=true;
  copyButton.style.cssText='background:#162e24;color:var(--green);border-color:#72977e';
  byId('submitReg').after(copyButton);
  let snapshot=null,closeCopy=null;
  function setCopy(own){
    if(JSON.stringify(own)!==JSON.stringify(snapshot)){
      closeCopy?.(); closeCopy=null; snapshot=own;
    }
    copyButton.hidden=!own;
  }
  copyButton.addEventListener('click',async()=>{
    if(!snapshot||busy||!open())return;
    const saved=snapshot;
    copyButton.disabled=true;
    try{
      const {openCopy}=await import('./afschrift.js?v=4');
      if(open()&&saved===snapshot&&!busy){
        closeCopy?.();
        closeCopy=openCopy(saved);
      }
    }catch{setStatus('Afschrift niet beschikbaar. Vernieuw de pagina en probeer opnieuw.',true);}
    finally{copyButton.disabled=busy;}
  });
  const clearPlea=byId('clearPlea');
  if(clearPlea){
    byId('regForm').addEventListener('change',()=>{
      clearPlea.hidden=!byId('regForm').querySelector('input[name=vote]:checked');
    });
    clearPlea.onclick=()=>{
      for(const radio of byId('regForm').querySelectorAll('input[name=vote]'))radio.checked=false;
      clearPlea.hidden=true;
    };
  }
  function fillForm(own){
    if(clearPlea)clearPlea.hidden=!own?.vote;
    byId('regForm').reset();
    if(own){
      byId('alias').value=own.codename;byId('statement').value=own.message;byId('wish').value=own.wish;
      byId('country').value=own.country;byId('city').value=own.city;
      for(const radio of byId('regForm').querySelectorAll('input[name=vote]'))radio.checked=radio.value===own.vote;
    }
    byId('submitReg').textContent=own?'Verklaring bijwerken':'Verklaring opnemen in dossier';
  }
  function render(data,prefill=false){
    setCopy(data.own);
    withdraw.hidden=!data.own;withdraw.style.display=data.own?'block':'none';
    byId('entryCount').textContent=data.entries.length;
    renderEntries(data.entries,data.own);renderVotes(data.entries);renderRegion(data.entries);
    if(prefill)fillForm(data.own);
    byId('regContent').hidden=false;
  }
  async function run(action,{prefill=false,success='',initial=false}={}){
    if(busy||!authorized||!open())return;
    busy=true;const thisEpoch=epoch;controller=new AbortController();
    copyButton.disabled=true;withdraw.disabled=true;byId('submitReg').disabled=true;byId('reloadReg').disabled=true;byId('regRetry').hidden=true;
    if(initial)setStatus('Register wordt opgevraagd…');
    try{
      const data=await action();
      if(thisEpoch!==epoch||!open())return;
      render(data,prefill);setStatus(success);
    }catch(error){
      if(thisEpoch!==epoch||!open())return;
      setStatus(error.message,true);
      if(byId('regContent').hidden)byId('regRetry').hidden=false;
    }finally{
      if(thisEpoch===epoch){busy=false;controller=null;copyButton.disabled=false;withdraw.disabled=false;byId('submitReg').disabled=false;byId('reloadReg').disabled=false;}
    }
  }
  function closeRegister(focus=false){
    if(!open())return;
    setCopy(null);
    epoch++;controller?.abort();controller=null;busy=false;
    byId('registerArea').hidden=true;byId('openRegister').setAttribute('aria-expanded','false');
    byId('openRegister').disabled=false;byId('regContent').hidden=true;byId('regRetry').hidden=true;
    byId('entryList').replaceChildren();byId('regForm').reset();setStatus('');
    if(focus)byId('openRegister').focus();
  }
  function load(prefill=true){return run(()=>api('/api/register'),{prefill,initial:true});}
  byId('openRegister').addEventListener('click',()=>{
    if(!authorized||open())return;
    closeVideo();byId('registerArea').hidden=false;byId('openRegister').disabled=true;
    byId('openRegister').setAttribute('aria-expanded','true');byId('registerTitle').focus({preventScroll:true});
    byId('registerArea').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
    load();
  });
  byId('closeRegister').addEventListener('click',()=>closeRegister(true));
  window.addEventListener('close-register',()=>closeRegister());
  byId('reloadReg').addEventListener('click',()=>load(false));
  byId('regRetry').addEventListener('click',()=>load());
  byId('regForm').addEventListener('submit',event=>{
    event.preventDefault();
    const vote=byId('regForm').querySelector('input[name=vote]:checked')?.value||'';
    const data={codename:byId('alias').value,message:byId('statement').value,wish:byId('wish').value,country:byId('country').value,city:byId('city').value,vote};
    run(()=>api('/api/register','POST',data),{prefill:true,success:'VERKLARING GEREGISTREERD · Uw medewerking wordt gewaardeerd.'});
  });
})();