firebase.initializeApp(firebaseConfig);
const auth=firebase.auth(),db=firebase.firestore(),FV=firebase.firestore.FieldValue;
const $=s=>document.querySelector(s),app=$('#app');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const toast=m=>{const t=$('#toast');t.textContent=m;t.style.display='block';setTimeout(()=>t.style.display='none',3000)};
const sz=b=>b>1e6?(b/1e6).toFixed(1)+' MB':Math.ceil(b/1e3)+' KB';
const ago=t=>{if(!t)return'';const s=(Date.now()-t.toMillis())/1000;return s<3600?Math.max(1,~~(s/60))+' min ago':s<86400?~~(s/3600)+' hours ago':~~(s/86400)+' days ago'};
const MAX=50*1024*1024,BAD=/\.(exe|bat|cmd|scr|msi|vbs|ps1|jar)$/i;
// ডাউনলোডে অটো-রেটিং: প্রতি ডাউনলোড = ৩ স্টারের খুব ছোট (০.০৫) ভোট

// ===== Supabase Storage (ফাইল রাখার জন্য) =====
const sbUrl=p=>`${SB_URL}/storage/v1/object/public/${SB_BUCKET}/${p}`;
function sbUp(path,f,cb){return new Promise((ok,no)=>{const x=new XMLHttpRequest();x.open('POST',`${SB_URL}/storage/v1/object/${SB_BUCKET}/${path}`);
  x.setRequestHeader('apikey',SB_KEY);x.setRequestHeader('Authorization','Bearer '+SB_KEY);x.setRequestHeader('Content-Type',f.type||'application/octet-stream');
  x.upload.onprogress=e=>cb&&e.lengthComputable&&cb(e.loaded/e.total*100);x.onload=()=>x.status<300?ok(sbUrl(path)):no(new Error('Upload failed: '+x.responseText));x.onerror=()=>no(new Error('Network error'));x.send(f)})}
const sbDel=p=>fetch(`${SB_URL}/storage/v1/object/${SB_BUCKET}/${p}`,{method:'DELETE',headers:{apikey:SB_KEY,Authorization:'Bearer '+SB_KEY}});
const calc=(s,c,d)=>(s+3*.05*d)/(c+.05*d);
let H='',U=null,ADM=false,BAN=false,cache=[],last=null,blocks=[],S={};

auth.onAuthStateChanged(async u=>{U=u;ADM=BAN=false;
  if(u){try{H=await ensureUser(u);BAN=(await db.collection('banned').doc(u.uid).get()).exists;ADM=(await db.collection('admins').doc(u.uid).get()).exists}catch(e){}}
  $('#nav').innerHTML=u?`${ADM?'<a href="/admin" class="btn btn2">Admin</a> ':''}<a href="/upload" class="btn">Upload</a> <a href="/me"><img class="av" style="width:32px;height:32px" src="${esc(u.photoURL||'')}"></a>`:`<a href="/login" class="btn">Login</a>`;route()});
const go=p=>{location.href=p};
async function google(){try{await auth.signInWithPopup(new firebase.auth.GoogleAuthProvider());go('/')}catch(e){toast(e.message)}}
const gate=()=>app.innerHTML=`<div class="box auth"><h3>Login দরকার</h3><p class="mu">Upload, Comment ও Rating দিতে একাউন্ট লাগবে।</p><a class="btn" href="/login">Login / Register</a></div>`;
const canWrite=()=>{if(!U){go('/login');return false}if(BAN){toast('আপনার একাউন্ট সাসপেন্ড করা হয়েছে');return false}return true};

async function ensureUser(u){const r=db.collection('users').doc(u.uid),d=await r.get();if(d.exists)return d.data().handle;
  const n=u.displayName||(u.email||'user').split('@')[0],h=(n.toLowerCase().replace(/[^a-z0-9]+/g,'')||'user')+Math.random().toString(36).slice(2,6);
  await r.set({name:n,photo:u.photoURL||'',handle:h,joined:FV.serverTimestamp()});return h}
function route(){const pg=document.body.dataset.page,p=location.pathname.split('/').filter(Boolean);
  if(pg==='home')return home();if(['login','register','forgot'].includes(pg))return login(pg);
  if(pg==='post')return post(p[1]);if(pg==='profile')return profile(p[1]);if(pg==='explore')return search(new URLSearchParams(location.search).get('q')||'');
  if(!U)return gate();if(pg==='upload')return upload();if(pg==='me')return me();if(pg==='admin')return admin()}
async function profile(h){app.innerHTML='Loading...';const s=await db.collection('users').where('handle','==',h).limit(1).get();
  if(s.empty)return app.innerHTML='<div class="box">ইউজার পাওয়া যায়নি</div>';const u=s.docs[0].data(),id=s.docs[0].id;
  const q=await db.collection('posts').where('uid','==',id).where('vis','==','public').get(),ps=q.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(b.avg||0)-(a.avg||0));
  document.title=u.name+' • FileDrop Hub';
  app.innerHTML=`<div class="box row"><img src="${esc(u.photo||'')}" style="width:80px;height:80px;border-radius:50%;background:#334"><div><h2 style="margin:0">${esc(u.name)}</h2><span class="mu">@${esc(h)}</span></div></div>
  <div class="row"><div class="box" style="flex:1;text-align:center"><h2>${ps.length}</h2>Posts</div><div class="box" style="flex:1;text-align:center"><h2>${ps.reduce((a,p)=>a+(p.downloads||0),0)}</h2>Downloads</div></div>
  <h3>Uploads</h3><div class="grid">${ps.map(card).join('')||'<p class="mu">কোনো আপলোড নেই</p>'}</div>`}

function card(p){return `<div class="card" onclick="go('/post/${p.id}')"><div class="th" style="background-image:url('${esc(p.thumbUrl||'')}')"></div><div class="in"><h4>${esc(p.title)}</h4><div class="meta"><span><img class="av" src="${esc(p.uphoto||'')}"><a href="/u/${esc(p.uhandle||'')}" onclick="event.stopPropagation()">${esc(p.uname)}</a></span><span>⭐${(p.avg||0).toFixed(1)}</span></div><div class="meta" style="margin-top:4px"><span>⬇ ${p.downloads||0}</span><span>${ago(p.createdAt)}</span></div></div></div>`}
async function loadTop(more){let q=db.collection('posts').where('vis','==','public').orderBy('avg','desc').limit(12);if(more&&last)q=q.startAfter(last);
  const s=await q.get();if(s.docs.length)last=s.docs[s.docs.length-1];const a=s.docs.map(d=>({id:d.id,...d.data()}));cache=more?cache.concat(a):a;return a}
async function home(){
  app.innerHTML=`<div class="hero"><div class="mu">Upload • Share • Discover • Download</div><h1>Welcome to FileDrop <b>Hub</b></h1><p class="mu">Upload and share any file with the community!</p><a class="btn" href="/upload">Start Uploading →</a></div><h3>Top Rated Posts 🔥</h3><div class="grid" id="g">Loading...</div><p style="text-align:center"><button class="btn2" id="more">Load more</button></p>`;
  last=null;const a=await loadTop(false);$('#g').innerHTML=a.map(card).join('')||'<p class="mu">এখনো কোনো পোস্ট নেই।</p>';
  $('#more').onclick=async()=>{const n=await loadTop(true);$('#g').insertAdjacentHTML('beforeend',n.map(card).join(''));if(!n.length)$('#more').remove()}}
const qi=$('#q'),sg=$('#sug');
qi.onfocus=async()=>{if(!cache.length)await loadTop(false);sug(qi.value)};qi.oninput=()=>sug(qi.value);
document.addEventListener('click',e=>{if(!e.target.closest('.sw'))sg.style.display='none'});
function sug(v){v=v.toLowerCase();const m=cache.filter(p=>p.title.toLowerCase().includes(v)).slice(0,6);
  sg.innerHTML=m.map(p=>`<div onclick="sg.style.display='none';go('/post/${p.id}')">🔎 ${esc(p.title)}</div>`).join('');sg.style.display=m.length?'block':'none'}
qi.onkeydown=e=>{if(e.key==='Enter'){sg.style.display='none';go('/explore?q='+encodeURIComponent(qi.value))}};
async function search(v){app.innerHTML='Loading...';const s=await db.collection('posts').where('vis','==','public').orderBy('avg','desc').limit(100).get();v=v.toLowerCase();
  const r=s.docs.map(d=>({id:d.id,...d.data()})).filter(p=>(p.title+' '+(p.tags||[]).join(' ')).toLowerCase().includes(v));
  app.innerHTML=`<h3>Results for "${esc(v)}"</h3><div class="grid">${r.map(card).join('')||'<p class="mu">কিছু পাওয়া যায়নি</p>'}</div>`}

function login(m){
  const t={login:'Login to your account',register:'Create your account',forgot:'Reset password'}[m];
  app.innerHTML=`<div class="box auth"><h2>${t}</h2><button class="btn2" style="width:100%;margin-bottom:12px" onclick="google()">G Continue with Google</button>
  ${m==='register'?'<input id="un" placeholder="Username">':''}<input id="em" type="email" placeholder="Email Address">${m!=='forgot'?'<input id="pw" type="password" placeholder="Password">':''}
  <button style="width:100%" id="go">${m==='login'?'Login':m==='register'?'Register Account':'Send reset link'}</button>
  <p class="mu" style="font-size:13px">${m==='login'?'<a href="/forgot">Forgot Password?</a> • <a href="/register">Register</a>':'<a href="/login">Login</a>'}</p></div>`;
  $('#go').onclick=async()=>{try{const e=$('#em').value;
    if(m==='login'){await auth.signInWithEmailAndPassword(e,$('#pw').value);go('/')}
    else if(m==='register'){const c=await auth.createUserWithEmailAndPassword(e,$('#pw').value);await c.user.updateProfile({displayName:$('#un').value});await ensureUser(c.user);await db.collection('users').doc(c.user.uid).set({name:$('#un').value},{merge:true});go('/')}
    else{await auth.sendPasswordResetEmail(e);toast('Reset link পাঠানো হয়েছে')}}catch(x){toast(x.message)}}}

// ===== রিচ ডেসক্রিপশন রেন্ডার (Preview ও Details একই) =====
const okc=c=>/^#[0-9a-f]{6}$/i.test(c)?c:'#ffffff';
function sty(b){const s=Math.min(60,Math.max(10,+b.sz||16));
  if(b.m==='rgb')return{c:'rgb',s:`font-size:${s}px`};
  if(b.m==='grad')return{c:'grad',s:`background-image:linear-gradient(90deg,${okc(b.c1)},${okc(b.c2)});font-size:${s}px`};
  return{c:'',s:`color:${okc(b.c1)};font-size:${s}px`}}
function render(bs,p){return (bs||[]).map(b=>{const y=sty(b);
  if(b.t==='text')return `<div class="${y.c}" style="${y.s}">${esc(b.v).replace(/\n/g,'<br>')}</div>`;
  if(b.t==='h')return `<div class="${y.c}" style="${y.s};font-weight:800">${esc(b.v)}</div>`;
  if(b.t==='hr')return `<div class="hr ${b.m==='rgb'?'rgbbg':''}" style="${b.m==='grad'?`background-image:linear-gradient(90deg,${okc(b.c1)},${okc(b.c2)})`:b.m==='rgb'?'':`background:${okc(b.c1)}`}"></div>`;
  if(b.t==='img'&&b.u)return `<div><img src="${esc(b.u)}"></div>`;
  if(b.t==='video'&&b.u)return `<div><video src="${esc(b.u)}" controls playsinline></video></div>`;
  if(b.t==='link'&&/^https?:\/\//i.test(b.u))return `<div><a href="${esc(b.u)}" target="_blank" rel="noopener noreferrer nofollow">${esc(b.v||b.u)}</a></div>`;
  if(b.t==='dl')return `<div><button class="dlb">⬇ Download File</button></div>`;return ''}).join('')}
function renderPost(p){
  const pv=p._ph?`<iframe sandbox="allow-scripts" srcdoc="${esc(p._ph)}"></iframe>`:p.previewUrl?`<iframe sandbox="allow-scripts" data-src="${esc(p.previewUrl)}"></iframe>`:'';
  return `${p.thumbUrl?`<img src="${esc(p.thumbUrl)}" style="max-width:100%;border-radius:12px">`:''}
  <h2>${esc(p.title)}</h2><div class="mu"><img class="av" src="${esc(p.uphoto||'')}"><a href="/u/${esc(p.uhandle||'')}">${esc(p.uname)}</a> • ${ago(p.createdAt)||'now'} • ${esc(p.lang)} • ${sz(p.fileSize||0)}</div>
  <p>${(p.tags||[]).map(t=>`<span class="tag">${esc(t)}</span>`).join('')}</p><div class="mu">⭐ ${(p.avg||0).toFixed(1)} • ⬇ ${p.downloads||0}</div>
  <div class="row" style="margin:12px 0"><button class="dlb">⬇ Download File</button><button class="btn2" id="cp">Copy Link</button><button class="btn2" id="rp">🚩 Report</button></div>
  ${pv?`<h3>Website Preview</h3>${pv}`:''}<div class="desc">${render(p.blocks,p)}</div>`}

// ===== Zip/HTML থেকে স্যান্ডবক্স প্রিভিউ বানানো =====
const MIME={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',svg:'image/svg+xml',webp:'image/webp'};
const rs2=(from,h)=>{const o=[];((from.indexOf('/')>-1?from.slice(0,from.lastIndexOf('/')+1):'')+h).split('/').forEach(s=>{if(s==='..')o.pop();else if(s&&s!=='.')o.push(s)});return o.join('/')};
const cl=p=>decodeURI((p||'').split(/[?#]/)[0]);
// প্রিভিউ ফ্রেমের ভেতরে চলে: একাধিক পেজের লিংক ধরে অন্য পেজ দেখায়
function previewRouter(){var P=window.__P;
  function load(t){window.__C=t;document.open();document.write(P[t]);document.close();reg()}
  function reg(){document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href]');if(!a)return;var h=a.getAttribute('href')||'';if(!h||h.charAt(0)==='#'||/^([a-z]+:|\/\/)/i.test(h))return;h=h.split(/[?#]/)[0];var c=window.__C,o=[];((c.indexOf('/')>-1?c.slice(0,c.lastIndexOf('/')+1):'')+h).split('/').forEach(function(s){if(s==='..')o.pop();else if(s&&s!=='.')o.push(s)});var k=o.join('/'),t=P[k]!==undefined?k:P[k+'.html']!==undefined?k+'.html':P[k+'/index.html']!==undefined?k+'/index.html':null;e.preventDefault();if(t!==null){load(t);window.scrollTo(0,0)}})}
  setTimeout(function(){load(window.__C)},0)}
async function makePreview(f){if(/\.html?$/i.test(f.name))return await f.text();if(!/\.zip$/i.test(f.name))return'';
  const z=await JSZip.loadAsync(f),n=Object.keys(z.files).filter(k=>!z.files[k].dir&&!/^__MACOSX/.test(k));
  const ix=n.find(k=>/(^|\/)index\.html?$/i.test(k))||n.find(k=>/\.html?$/i.test(k));if(!ix)return'';
  const base=ix.includes('/')?ix.slice(0,ix.lastIndexOf('/')+1):'',P={};
  const cssIn=async(t,path)=>{for(const m of [...t.matchAll(/url\(\s*['"]?([^'")]+?)['"]?\s*\)/g)]){const u=m[1];if(/^(data:|https?:|\/\/|#)/i.test(u))continue;
    const ex=cl(u).split('.').pop().toLowerCase(),x=z.file(base+rs2(path,cl(u)));if(x&&MIME[ex])t=t.split(m[0]).join('url(data:'+MIME[ex]+';base64,'+await x.async('base64')+')')}return t};
  for(const k of n.filter(k=>k.startsWith(base)&&/\.html?$/i.test(k))){const rel=k.slice(base.length),G=p=>z.file(base+rs2(rel,cl(p)));
    const d=new DOMParser().parseFromString(await z.file(k).async('string'),'text/html');
    for(const l of [...d.querySelectorAll('link[rel=stylesheet]')]){const x=G(l.getAttribute('href'));if(x){const s=d.createElement('style');s.textContent=await cssIn(await x.async('string'),rs2(rel,cl(l.getAttribute('href'))));l.replaceWith(s)}}
    for(const s of [...d.querySelectorAll('script[src]')]){const x=G(s.getAttribute('src'));if(x){const e=d.createElement('script');e.textContent=await x.async('string');s.replaceWith(e)}}
    for(const i of [...d.querySelectorAll('img[src]')]){const x=G(i.getAttribute('src'));if(x){const ex=cl(i.getAttribute('src')).split('.').pop().toLowerCase();i.setAttribute('src',`data:${MIME[ex]||'image/png'};base64,`+await x.async('base64'))}}
    P[rel]='<!DOCTYPE html>'+d.documentElement.outerHTML}
  return '<!DOCTYPE html><html><head><meta charset="utf-8"></head><body><script>window.__P='+JSON.stringify(P).replace(/</g,'\\u003c')+';window.__C='+JSON.stringify(ix.slice(base.length))+';('+previewRouter.toString()+')()</scr'+'ipt></body></html>'}

// ===== Upload পেজ =====
function upload(){
  if(BAN)return app.innerHTML='<div class="box">আপনার একাউন্ট সাসপেন্ড।</div>';
  blocks=[{t:'text',v:'',m:'solid',c1:'#ffffff',c2:'#7a3cff',sz:16}];S={};
  app.innerHTML=`<h2>Upload Your File 🚀</h2><div class="box">
  <label>File * (যেকোনো ফাইল; HTML বা ZIP দিলে Website Preview অটো আসবে)</label><input type="file" id="f">
  <label>Title *</label><input id="ti" oninput="pv()"><label>Thumbnail</label><input type="file" id="th" accept="image/*">
  <div class="row"><div style="flex:1"><label>Tags (কমা দিয়ে)</label><input id="tg" oninput="pv()"></div><div style="flex:1"><label>Language</label><input id="lg" value="English"></div>
  <div style="flex:1"><label>Visibility</label><select id="vi"><option value="public">Public</option><option value="unlisted">Unlisted</option></select></div></div></div>
  <div class="box"><h3>Description</h3><div id="ed"></div><div class="row">
  <button class="btn2" onclick="add('text')">+ Text</button><button class="btn2" onclick="add('h')">+ Heading</button><button class="btn2" onclick="add('hr')">+ Line ───</button><button class="btn2" onclick="add('img')">+ Photo/GIF</button><button class="btn2" onclick="add('video')">+ Video</button><button class="btn2" onclick="add('link')">+ Link</button><button class="btn2" onclick="add('dl')">+ Download button</button></div></div>
  <div class="box"><h3>👁 Live Preview</h3><div id="pv"></div></div>
  <div class="bar"><i id="pb"></i></div><p id="ps" class="mu"></p><button id="pub">Publish Post</button>`;
  $('#f').onchange=async e=>{S.f=e.target.files[0];S.ph='';if(S.f){try{S.ph=await makePreview(S.f)}catch(x){}}pv()};
  $('#th').onchange=e=>{S.th=e.target.files[0];S.tl=S.th?URL.createObjectURL(S.th):'';pv()};
  draw();$('#pub').onclick=publish}
function add(t){blocks.push({t,v:'',u:'',m:'solid',c1:'#ffffff',c2:'#7a3cff',sz:t==='h'?26:16});draw()}
const sel=(i,v)=>`<select style="width:auto" onchange="blocks[${i}].m=this.value;draw()">${[['solid','Solid'],['grad','2-Color Gradient'],['rgb','RGB Animated']].map(o=>`<option value="${o[0]}" ${v==o[0]?'selected':''}>${o[1]}</option>`).join('')}</select>`;
function ctl(b,i,size){return `<div class="row" style="margin-top:6px">${sel(i,b.m)}${b.m!=='rgb'?`<input type="color" value="${okc(b.c1)}" oninput="blocks[${i}].c1=this.value;pv()">`:''}${b.m==='grad'?`<input type="color" value="${okc(b.c2)}" oninput="blocks[${i}].c2=this.value;pv()">`:''}${size?`<input type="number" min="10" max="60" value="${b.sz||16}" style="width:70px" oninput="blocks[${i}].sz=this.value;pv()">`:''}</div>`}
function draw(){$('#ed').innerHTML=blocks.map((b,i)=>{let x='';
  if(b.t==='text')x=`<textarea rows="3" placeholder="Write something amazing..." oninput="blocks[${i}].v=this.value;pv()">${esc(b.v)}</textarea>${ctl(b,i,1)}`;
  else if(b.t==='h')x=`<input placeholder="Heading" value="${esc(b.v)}" oninput="blocks[${i}].v=this.value;pv()">${ctl(b,i,1)}`;
  else if(b.t==='hr')x=ctl(b,i,0);
  else if(b.t==='link')x=`<input placeholder="Link text" value="${esc(b.v)}" oninput="blocks[${i}].v=this.value;pv()" style="margin-bottom:6px"><input placeholder="https://..." value="${esc(b.u)}" oninput="blocks[${i}].u=this.value;pv()">`;
  else if(b.t==='dl')x='<span class="mu">এই জায়গায় Download বাটন দেখাবে</span>';
  else x=`<input type="file" accept="${b.t}/*" onchange="blk(${i},this.files[0])"> <span class="mu">${b.u?'✔ uploaded':''}</span>`;
  return `<div class="blk"><div class="row" style="justify-content:space-between"><b>${{text:'Text',h:'Heading',hr:'Line',img:'Photo/GIF',video:'Video',link:'Link',dl:'Download'}[b.t]}</b><span><button class="btn2" onclick="mv(${i},-1)">↑</button> <button class="btn2" onclick="mv(${i},1)">↓</button> <button class="red" onclick="blocks.splice(${i},1);draw()">✕</button></span></div>${x}</div>`}).join('');pv()}
function mv(i,d){const j=i+d;if(j<0||j>=blocks.length)return;[blocks[i],blocks[j]]=[blocks[j],blocks[i]];draw()}
async function blk(i,f){if(!f)return;if(f.size>MAX)return toast('ফাইল বড়');toast('Uploading...');
  blocks[i].u=await sbUp(`public/${U.uid}/${Date.now()}_${f.name.replace(/[^\w.-]/g,'_')}`,f);draw();toast('Done')}
function pv(){const e=$('#pv');if(!e)return;e.innerHTML=renderPost({title:$('#ti').value||'Title',blocks,uname:U.displayName||'you',uphoto:U.photoURL,fileSize:S.f?.size,lang:$('#lg').value,tags:$('#tg').value.split(',').map(x=>x.trim()).filter(Boolean),thumbUrl:S.tl,_ph:S.ph,avg:0,downloads:0})}
async function publish(){
  if(!canWrite())return;const f=S.f,ti=$('#ti').value.trim();
  if(!f||!ti)return toast('ফাইল আর টাইটেল দিন');if(f.size>MAX)return toast('সর্বোচ্চ 50MB');if(BAD.test(f.name))return toast('এই ফাইল টাইপ অনুমোদিত নয়');
  $('#pub').disabled=true;const path=`files/${U.uid}/${Date.now()}_${f.name.replace(/[^\w.-]/g,'_')}`;
  try{await sbUp(path,f,p=>{$('#pb').style.width=p+'%';$('#ps').textContent=~~p+'%'});let thumbUrl='',previewUrl='';
    if(S.th)thumbUrl=await sbUp(`public/${U.uid}/th_${Date.now()}`,S.th);
    if(S.ph)previewUrl=await sbUp(`public/${U.uid}/pv_${Date.now()}.txt`,new Blob([S.ph],{type:'text/plain'}));
    const ref=await db.collection('posts').add({title:ti,blocks,tags:$('#tg').value.split(',').map(x=>x.trim()).filter(Boolean),lang:$('#lg').value,vis:$('#vi').value,
      filePath:path,fileName:f.name,fileSize:f.size,fileType:f.type||'',thumbUrl,previewUrl,uid:U.uid,uhandle:H,uname:U.displayName||'user',uphoto:U.photoURL||'',
      ratingSum:0,ratingCount:0,avg:0,downloads:0,createdAt:FV.serverTimestamp()});
    go('/post/'+ref.id)}catch(e){toast(e.message);$('#pub').disabled=false}}

// ===== File Details =====
async function post(id){
  const d=await db.collection('posts').doc(id).get();if(!d.exists)return app.innerHTML='<div class="box">পোস্ট পাওয়া যায়নি</div>';
  const p={id,...d.data()};
  app.innerHTML=`<div class="box">${renderPost(p)}</div><div class="box"><h3>Rate this file</h3><div id="stars"></div></div>
  <div class="box"><h3>Comments</h3><div class="row"><input id="cm" placeholder="Write a comment..." style="flex:1"><button id="cs">Post</button></div><div id="cl"></div></div><h3>Related files</h3><div class="grid" id="rel"></div>`;
  {const fr=document.querySelector('iframe[data-src]');if(fr)fetch(fr.dataset.src).then(r=>r.text()).then(h=>fr.srcdoc=h)}
  $('#cp').onclick=()=>{navigator.clipboard.writeText(location.href);toast('Link copied')};
  $('#rp').onclick=async()=>{if(!canWrite())return;const r=prompt('Report এর কারণ');if(r){await db.collection('reports').add({postId:id,title:p.title,owner:p.uid,reason:r,by:U.uid,at:FV.serverTimestamp()});toast('Report পাঠানো হয়েছে')}};
  document.querySelectorAll('.dlb').forEach(b=>b.onclick=async()=>{ // লগইন ছাড়াই ডাউনলোড, অটো-রেটিং সহ
    try{const u=sbUrl(p.filePath)+'?download='+encodeURIComponent(p.fileName),pr=db.collection('posts').doc(id);
      await db.runTransaction(async t=>{const a=(await t.get(pr)).data(),dl=(a.downloads||0)+1;t.update(pr,{downloads:dl,avg:calc(a.ratingSum||0,a.ratingCount||0,dl)})});
      const a=document.createElement('a');a.href=u;a.download=p.fileName;a.rel='noopener';a.click()}catch(e){toast(e.message)}});
  let mine=0;if(U){const r=await db.collection('posts').doc(id).collection('ratings').doc(U.uid).get();mine=r.exists?r.data().v:0}
  const ds=()=>{$('#stars').innerHTML=[1,2,3,4,5].map(n=>`<span class="star ${n<=mine?'on':''}" data-n="${n}">★</span>`).join('');document.querySelectorAll('.star').forEach(s=>s.onclick=()=>rate(+s.dataset.n))};ds();
  async function rate(n){if(!canWrite())return;const pr=db.collection('posts').doc(id),rr=pr.collection('ratings').doc(U.uid);
    await db.runTransaction(async t=>{const a=await t.get(pr),o=await t.get(rr);let s=a.data().ratingSum||0,c=a.data().ratingCount||0;
      if(o.exists)s-=o.data().v;else c++;s+=n;t.set(rr,{v:n});t.update(pr,{ratingSum:s,ratingCount:c,avg:calc(s,c,a.data().downloads||0)})});mine=n;ds();toast('Rated '+n)}
  const lc=async()=>{const s=await db.collection('posts').doc(id).collection('comments').orderBy('at','desc').limit(50).get();
    $('#cl').innerHTML=s.docs.map(c=>{const x=c.data();return `<div class="blk"><b>${esc(x.uname)}</b> <span class="mu">${ago(x.at)}</span><br>${esc(x.text)} ${U&&(U.uid===x.uid||U.uid===p.uid)?`<a data-d="${c.id}">🗑</a>`:''}</div>`}).join('');
    document.querySelectorAll('[data-d]').forEach(a=>a.onclick=async()=>{await db.collection('posts').doc(id).collection('comments').doc(a.dataset.d).delete();lc()})};lc();
  $('#cs').onclick=async()=>{if(!canWrite())return;const v=$('#cm').value.trim();if(!v)return;
    await db.collection('posts').doc(id).collection('comments').add({uid:U.uid,uname:U.displayName||'user',text:v,at:FV.serverTimestamp()});$('#cm').value='';lc()};
  const rs=await db.collection('posts').where('vis','==','public').orderBy('avg','desc').limit(5).get();
  $('#rel').innerHTML=rs.docs.filter(x=>x.id!==id).slice(0,4).map(x=>card({id:x.id,...x.data()})).join('')}

// ===== Dashboard =====
async function me(){
  const s=await db.collection('posts').where('uid','==',U.uid).get(),ps=s.docs.map(d=>({id:d.id,...d.data()})),dl=ps.reduce((a,p)=>a+(p.downloads||0),0);
  app.innerHTML=`<div class="box row"><img src="${esc(U.photoURL||'')}" style="width:70px;height:70px;border-radius:50%;background:#334"><div style="flex:1"><h2 style="margin:0">${esc(U.displayName||'User')}</h2><span class="mu">${esc(U.email)}</span> • <a href="/u/${H}">Public profile</a></div>
  <input id="nm" placeholder="নতুন নাম" style="max-width:160px"><button id="sn">Save</button><button class="btn2" id="lo">Logout</button></div>
  <div class="row"><div class="box" style="flex:1;text-align:center"><h2>${ps.length}</h2>Posts</div><div class="box" style="flex:1;text-align:center"><h2>${dl}</h2>Downloads</div></div>
  <h3>My Uploads</h3>${ps.map(p=>`<div class="box row" style="justify-content:space-between"><a href="/post/${p.id}"><b>${esc(p.title)}</b></a><span class="mu">⭐${(p.avg||0).toFixed(1)} • ⬇${p.downloads||0}</span><span><button class="btn2" data-e="${p.id}">Edit</button> <button class="red" data-x="${p.id}">Delete</button></span></div>`).join('')||'<p class="mu">কোনো আপলোড নেই</p>'}`;
  $('#lo').onclick=()=>{auth.signOut();go('/')};
  $('#sn').onclick=async()=>{const n=$('#nm').value.trim();if(n){await U.updateProfile({displayName:n});await db.collection('users').doc(U.uid).set({name:n},{merge:true});toast('Saved');me()}};
  document.querySelectorAll('[data-e]').forEach(b=>b.onclick=async()=>{const p=ps.find(x=>x.id===b.dataset.e),t=prompt('নতুন টাইটেল',p.title);if(t){await db.collection('posts').doc(p.id).update({title:t});me()}});
  document.querySelectorAll('[data-x]').forEach(b=>b.onclick=async()=>{if(!confirm('Delete করবেন?'))return;const p=ps.find(x=>x.id===b.dataset.x);
    try{await sbDel(p.filePath)}catch(e){}await db.collection('posts').doc(p.id).delete();me()})}

// ===== Admin: রিপোর্ট দেখা, পোস্ট ডিলিট, একাউন্ট সাসপেন্ড =====
async function admin(){if(!ADM)return app.innerHTML='<div class="box">অনুমতি নেই</div>';
  const s=await db.collection('reports').orderBy('at','desc').limit(50).get();
  app.innerHTML=`<h2>Reports</h2>${s.docs.map(d=>{const r=d.data();return `<div class="box"><a href="/post/${r.postId}"><b>${esc(r.title)}</b></a><p class="mu">${esc(r.reason)}</p><div class="row"><button class="red" data-p="${d.id}">Delete post</button><button class="red" data-b="${d.id}">Suspend owner</button><button class="btn2" data-i="${d.id}">Dismiss</button></div></div>`}).join('')||'<p class="mu">কোনো রিপোর্ট নেই</p>'}`;
  const R=id=>s.docs.find(x=>x.id===id).data();
  document.querySelectorAll('[data-p]').forEach(b=>b.onclick=async()=>{await db.collection('posts').doc(R(b.dataset.p).postId).delete();await db.collection('reports').doc(b.dataset.p).delete();admin()});
  document.querySelectorAll('[data-b]').forEach(b=>b.onclick=async()=>{await db.collection('banned').doc(R(b.dataset.b).owner).set({at:FV.serverTimestamp()});toast('Suspended')});
  document.querySelectorAll('[data-i]').forEach(b=>b.onclick=async()=>{await db.collection('reports').doc(b.dataset.i).delete();admin()})}
