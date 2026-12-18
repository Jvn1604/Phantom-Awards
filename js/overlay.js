/* OBS OVERLAY · settings live in config.js
   Counts down the categories from the last (#28) to #1 (Game of the Year), the same numbers as the home page.
   Click / Space / → : next step   ← : back   R : reload results (keeps your place)
   Options added to the address:
     ?start=28      start at category number 28 (counts down). Without it, the overlay resumes where it was.
     ?auto=8        move on by itself: winner shown for 8 seconds, "And the winner is…" for 2.5 seconds
     ?cat=best-rpg  show only one category (its winner)
     ?bg=1          solid dark background (for a normal browser window / Window Capture)
     ?demo          fake results for a preview
   Results: if this browser is signed in to admin.html, the real totals show even while "Show results" is off
   (fans still see nothing). Otherwise the overlay can only show results once "Show results" is on.
*/
const {el,makeClient,configured,safeUrl}=PA;
const Q=new URLSearchParams(location.search),DEMO=Q.has('demo'),AUTO=+Q.get('auto')||0,ONLY=Q.get('cat'),START=parseInt(Q.get('start'),10);
if(Q.has('bg'))document.body.classList.add('bg');
const root=document.getElementById('o');
function say(m){root.innerHTML='';const p=el('div','panel');p.append(el('div','brand','PHANTOM AWARDS 2026'),el('div','msg',m));root.append(p);}
function medal(n){return el('span','medal m'+n,String(n));}

let cats=[],counts={},seq=[],ri=0,rs=0,timer=null,source='';
const POS='overlay_pos';
const save=()=>{try{localStorage.setItem(POS,JSON.stringify({ri,rs}));}catch(e){}};

async function load(){
  if(DEMO){
    cats=[['Game of the Year',['Resident Evil Requiem','Crimson Desert','Mina the Hollower','Pragmata']],['Best Boss Fight',['Saros','Mina the Hollower','Nioh 3']],['Best Soulslike',['Nioh 3','Code Vein II','Beast of Reincarnation']]]
      .map(([n,a],i)=>({id:'c'+i,name:n,num:i+1,noms:a.map((x,j)=>({id:i+'-'+j,name:x,img:null}))}));
    counts={};cats.forEach(c=>{counts[c.id]={};c.noms.forEach(n=>counts[c.id][n.id]=Math.floor(Math.random()*400)+20);});
    source='demo';
  }else{
    if(!configured){say('Paste your Supabase URL and key into config.js');return false;}
    // shares the admin sign-in (same browser) so the organiser can reveal on stream before results are public
    let sb;try{sb=makeClient({auth:{storageKey:'phantom-admin-auth',persistSession:true,autoRefreshToken:true}});}catch(e){say(e.message);return false;}
    const [c,n]=await Promise.all([sb.from('categories').select('*').order('sort').order('name'),sb.from('nominees').select('*').order('sort')]);
    if(c.error||n.error){say('Could not load: '+(c.error||n.error).message);return false;}
    let t=await sb.rpc('admin_totals');source='admin';
    if(t.error||!(t.data||[]).length){t=await sb.rpc('get_totals');source='public';}
    cats=c.data.filter(x=>!x.hidden).map((x,i)=>({id:x.id,name:x.name,num:i+1,noms:n.data.filter(m=>m.category_id===x.id).map(m=>({id:m.id,name:m.name,img:m.image_url}))}));
    counts={};(t.data||[]).forEach(r=>{(counts[r.category_id]=counts[r.category_id]||{})[r.choice]=r.votes;});
  }
  seq=[...cats].reverse();   // last category first, Game of the Year (#1) last
  if(ONLY)seq=seq.filter(c=>c.id===ONLY);
  if(!Object.keys(counts).length){say('No results yet. Sign in to admin.html in this browser, or turn on "Show results" in admin Settings.');return false;}
  return true;
}
function rank(c){
  const cc=counts[c.id]||{},tot=Object.values(cc).reduce((a,b)=>a+b,0);
  return c.noms.map(n=>({n,v:cc[n.id]||0,pct:tot?Math.round((cc[n.id]||0)*100/tot):0})).sort((a,b)=>b.v-a.v);
}
function draw(){
  save();
  root.innerHTML='';const p=el('div','panel');root.append(p);
  if(ri>=seq.length){p.append(el('div','brand','PHANTOM AWARDS 2026'),el('div','msg','Thank you for voting!'));return;}
  const c=seq[ri],r=rank(c),w=r[0];
  p.append(el('div','brand','PHANTOM AWARDS 2026'),el('div','num','#'+String(c.num).padStart(2,'0')),el('h2',0,c.name));
  if(rs===0){p.append(el('div','q','And the winner is…'));return;}
  if(!w||!w.v){p.append(el('div','msg','No votes'));return;}
  if(w.n.img&&safeUrl(w.n.img)!=='#'){const im=el('img','img');im.src=w.n.img;im.alt=w.n.name;im.referrerPolicy='no-referrer';im.onerror=()=>im.remove();p.append(im);}
  p.append(el('div','tagw','WINNER'),el('div','w',w.n.name),el('div','st',w.pct+'% · '+w.v+' votes'));
  const ru=r.slice(1,3).filter(x=>x.v>0);
  if(ru.length){const d=el('div','ru');ru.forEach((x,k)=>{const s=el('span');s.append(medal(k+2),document.createTextNode(x.n.name+' · '+x.pct+'%'));d.append(s);});p.append(d);}
}
function schedule(){
  clearTimeout(timer);
  if(!AUTO||ONLY&&rs===1||ri>=seq.length)return;
  timer=setTimeout(next,rs===0?2500:AUTO*1000);
}
function next(){
  if(ri>=seq.length)return;
  if(ONLY){rs=1;draw();return;}
  if(rs===0)rs=1;else{rs=0;ri++;}
  draw();schedule();
}
function prev(){clearTimeout(timer);if(rs===1)rs=0;else if(ri>0){ri--;rs=1;}draw();}
document.addEventListener('keydown',e=>{
  if(e.key===' '||e.key==='ArrowRight'){e.preventDefault();next();}
  else if(e.key==='ArrowLeft')prev();
  else if(e.key==='r'||e.key==='R')start(true);
});
document.addEventListener('click',next);
async function start(keepPlace){
  clearTimeout(timer);
  const ok=await load();if(!ok)return;
  if(ONLY){ri=0;rs=1;}
  else if(!keepPlace&&START>0){const k=seq.findIndex(c=>c.num===START);ri=k<0?0:k;rs=0;
    Q.delete('start');history.replaceState(null,'',location.pathname+(Q.toString()?'?'+Q:''));}   // ?start=N, used once: a later refresh resumes instead
  else if(!keepPlace){try{const s=JSON.parse(localStorage.getItem(POS)||'null');if(s&&s.ri<=seq.length){ri=s.ri;rs=s.rs;}}catch(e){}}   // resume after a refresh
  draw();schedule();
}
(document.fonts?document.fonts.ready:Promise.resolve()).then(()=>start(false));
