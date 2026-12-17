const guildData = {
  fish: {
    name: 'Tasty Fish', online: 18, count: 128,
    members: [
      ['MossyToast','Guild Master','online','aqua'],['KoiPond','Captain','online',''],['b0bafish','Captain','online','purple'],['SoupEnjoyer','Elite','online','rose'],['CloudedPearl','Elite','online','aqua'],['NoodleKnight','Member','away','']
    ],
    boards: {
      skill: [['MossyToast','58.42','skill avg','aqua'],['KoiPond','56.18','skill avg',''],['CloudedPearl','54.97','skill avg','purple'],['SoupEnjoyer','52.31','skill avg','rose'],['NoodleKnight','49.88','skill avg','aqua']],
      slayer: [['KoiPond','142.8M','slayer XP',''],['MossyToast','131.2M','slayer XP','aqua'],['SoupEnjoyer','98.4M','slayer XP','rose'],['b0bafish','86.1M','slayer XP','purple'],['CloudedPearl','73.6M','slayer XP','aqua']],
      networth: [['MossyToast','18.6B','networth','aqua'],['CloudedPearl','14.2B','networth','purple'],['KoiPond','11.8B','networth',''],['NoodleKnight','9.1B','networth','aqua'],['SoupEnjoyer','7.7B','networth','rose']]
    }
  },
  cod: {
    name: 'Tasty Cod', online: 11, count: 74,
    members: [['CrispyCod','Guild Master','online','aqua'],['DeepFryer','Captain','online',''],['SaltedBait','Captain','away','purple'],['LemonSlice','Elite','online','rose'],['ReefRunner','Elite','online','aqua'],['TinyTrawler','Member','online','']],
    boards: {
      skill: [['CrispyCod','57.91','skill avg','aqua'],['DeepFryer','55.08','skill avg',''],['LemonSlice','53.44','skill avg','rose'],['SaltedBait','51.29','skill avg','purple'],['ReefRunner','48.63','skill avg','aqua']],
      slayer: [['DeepFryer','126.3M','slayer XP',''],['CrispyCod','118.9M','slayer XP','aqua'],['SaltedBait','92.7M','slayer XP','purple'],['ReefRunner','76.5M','slayer XP','aqua'],['LemonSlice','70.1M','slayer XP','rose']],
      networth: [['CrispyCod','16.4B','networth','aqua'],['SaltedBait','12.6B','networth','purple'],['DeepFryer','10.9B','networth',''],['LemonSlice','8.4B','networth','rose'],['ReefRunner','7.2B','networth','aqua']]
    }
  }
};
let currentGuild = 'fish';
let board = 'level';
let expanded = false;
let rosterSort = { key: 'rank', direction: -1 };
let leaderboardSort = { key: 'score', direction: -1 };
function readStoredData(key){try{const data=JSON.parse(localStorage.getItem(key)||'{}');return data&&typeof data==='object'?data:{}}catch{return{}}}
function writeStoredData(key,data){try{localStorage.setItem(key,JSON.stringify(data))}catch{}}
function formatRefreshTime(timestamp){if(!timestamp)return'Never';const date=new Date(timestamp);const day=String(date.getDate()).padStart(2,'0');const month=String(date.getMonth()+1).padStart(2,'0');const year=date.getFullYear();const hours=String(date.getHours()).padStart(2,'0');const minutes=String(date.getMinutes()).padStart(2,'0');return`${day}.${month}.${year} ${hours}:${minutes}`}
function mergeLeaderboardResults(results,generatedAt=Date.now()){
  const players=new Map();
  for(const item of results){
    const guildName=item.guild==='fish'?'Tasty Fish':'Tasty Cod';
    for(const row of item.result.rows||[]){
      const identity=String(row.uuid||row.name).toLowerCase();
      const existing=players.get(identity);
      if(!existing) players.set(identity,{...row,guild:guildName});
      else{
        const guilds=new Set(existing.guild.split(' · '));
        guilds.add(guildName);
        existing.guild=[...guilds].join(' · ');
        if(existing.status==='api-off'&&row.status!=='api-off'){
          existing.score=row.score;
          delete existing.status;
        }else if(row.status!=='api-off'&&Number(row.score)>Number(existing.score)) existing.score=row.score;
      }
    }
  }
  return {rows:[...players.values()],generatedAt,unavailable:results.reduce((sum,item)=>sum+(Number(item.result.unavailable)||0),0)};
}
const liveGuildData = {};
const combinedLeaderboards = {};
const leaderboardRequests = new Set();
const guildRosterRequests = new Set();
let siteRefreshInProgress = false;
let serverCacheSyncInProgress = false;
let currentPage = 'home';
const $ = s => document.querySelector(s);
const initials = name => name.slice(0,2).toUpperCase();
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
function memberAvatar(member){
  const uuid=String(member[4]||'').replace(/[^a-f\d-]/gi,'');
  if(!uuid) return `<div class="avatar ${member[3]}">${escapeHtml(initials(member[0]))}</div>`;
  const imageUrl=`https://mc-heads.net/avatar/${encodeURIComponent(uuid)}/64.png`;
  const fallbackUrl=`https://crafatar.com/avatars/${encodeURIComponent(uuid)}?size=64&overlay`;
  return `<div class="avatar skin-avatar"><img src="${imageUrl}" data-fallback="${fallbackUrl}" alt="${escapeHtml(member[0])} Minecraft skin" loading="lazy" onerror="if(this.dataset.fallback){this.src=this.dataset.fallback;this.dataset.fallback=''}else{this.remove()}"></div>`;
}
function renderMembers(){
  const live=Boolean(liveGuildData[currentGuild]);
  const data=liveGuildData[currentGuild]||guildData[currentGuild];
  const query=$('#member-search').value.toLowerCase();
  const members=data.members.filter(m=>m[0].toLowerCase().includes(query));
  $('#member-list').innerHTML=members.slice(0,expanded?20:5).map(m=>live
    ?`<div class="member-row">${memberAvatar(m)}<div><div class="member-name">${escapeHtml(m[0])}</div><div class="member-rank">${escapeHtml(m[1])}</div></div></div>`
    :`<div class="member-row"><div class="avatar ${m[3]}">${initials(m[0])}</div><div><div class="member-name">${m[0]}</div><div class="member-rank">${m[1]}</div></div><span class="member-status ${m[2]==='online'?'online':''}">${m[2]==='online'?'● ONLINE':'◌ AWAY'}</span></div>`
  ).join('')||'<div class="member-row">No members found.</div>';
  const count=$('.roster-panel .roster-tools>span');
  if(count) count.innerHTML=live?`${data.count} MEMBERS`:`<i class="online-dot"></i> <b id="online-count">${data.online}</b> online`;
  const sampleTag=$('.roster-panel .sample-tag');
  if(sampleTag) sampleTag.textContent=live?'LIVE ROSTER':'SAMPLE DATA';
  document.querySelectorAll('.guild-card').forEach(card=>{card.classList.toggle('selected',card.dataset.guild===currentGuild);card.querySelector('.member-num').textContent=(liveGuildData[card.dataset.guild]||guildData[card.dataset.guild]).count});
  $('#show-members').innerHTML=expanded?'SHOW FEWER MEMBERS <span>↑</span>':'SHOW ALL MEMBERS <span>↓</span>';
}
function renderGuildPageMembers(){
  const live=Boolean(liveGuildData[currentGuild]);
  const data=liveGuildData[currentGuild] || {...guildData[currentGuild],members:[]};
  document.querySelector('.guild-roster-panel').classList.toggle('cod-selected',currentGuild==='cod');
  const input=$('#guild-member-search');
  const query=input.value.toLowerCase();
  const members=data.members.filter(m=>m[0].toLowerCase().includes(query)).slice().sort((a,b)=>{
    if(rosterSort.key==='rank'){
      const aMaster=/guild[\s_-]*master/i.test(a[1]);
      const bMaster=/guild[\s_-]*master/i.test(b[1]);
      if(aMaster!==bMaster) return aMaster?(rosterSort.direction===-1?-1:1):(rosterSort.direction===-1?1:-1);
    }
    const index=rosterSort.key==='rank'?1:0;
    return String(a[index]||'').localeCompare(String(b[index]||''),undefined,{sensitivity:'base',numeric:true})*rosterSort.direction;
  });
  $('#guild-page-title').textContent=`${data.name} members`;
  document.querySelectorAll('.guild-card').forEach(card=>{const selectedData=liveGuildData[card.dataset.guild]||guildData[card.dataset.guild];card.querySelector('.member-num').textContent=selectedData.count});
  const count=$('#guild-online-count').parentElement;
  count.innerHTML=live?`<b id="guild-online-count">${data.count}</b> MEMBERS`:`<i class="online-dot"></i><b id="guild-online-count">${data.online}</b> online`;
  $('#guild-data-message').textContent=live?'Guild roster from Hypixel.':'Preview roster. Click Refresh API to load live members.';
  document.querySelectorAll('.sort-button').forEach(button=>{
    const selected=button.dataset.sort===rosterSort.key;
    button.setAttribute('aria-sort',selected?(rosterSort.direction===1?'ascending':'descending'):'none');
    button.querySelector('.sort-arrow').textContent=selected?(rosterSort.direction===1?'↑':'↓'):'↕';
  });
  $('#guild-member-list').innerHTML=live?(members.map(m=>`<div class="member-row">${memberAvatar(m)}<div class="guild-player-name">${escapeHtml(m[0])}</div><span class="guild-rank-badge">${escapeHtml(m[1])}</span></div>`).join('')||'<div class="member-row">No members found.</div>'):'';
  updateGuildRefreshControls();
}
function updateGuildRefreshControls(){
  const button=$('#guild-refresh');
  if(!button) return;
  const refreshing=siteRefreshInProgress||guildRosterRequests.has(currentGuild);
  button.disabled=refreshing;
  button.textContent=refreshing?'REFRESHING…':'REFRESH API';
  $('#guild-updated').textContent=`Last refreshed: ${formatRefreshTime(liveGuildData[currentGuild]?.updatedAt)}`;
}
function updateLeaderboardRefreshControls(){
  const button=$('#leaderboard-refresh');
  if(!button) return;
  const refreshing=siteRefreshInProgress||leaderboardRequests.has(`combined:${board}`);
  button.disabled=refreshing;
  button.textContent=refreshing?'REFRESHING…':'REFRESH API';
  $('#leaderboard-updated').textContent=`Last refreshed: ${formatRefreshTime(combinedLeaderboards[board]?.generatedAt)}`;
}
function renderBoard(){
  const data=combinedLeaderboards[board];
  const query=$('#leaderboard-search').value.trim().toLocaleLowerCase();
  updateLeaderboardRefreshControls();
  $('#leader-score-label').textContent=board==='level'?'SkyBlock Level':'Networth';
  document.querySelectorAll('.leader-sort-button').forEach(button=>{
    const selected=button.dataset.leaderSort===leaderboardSort.key;
    button.setAttribute('aria-sort',selected?(leaderboardSort.direction===1?'ascending':'descending'):'none');
    button.querySelector('.sort-arrow').textContent=selected?(leaderboardSort.direction===1?'↑':'↓'):'↕';
  });
  if(!data){
    $('#leader-list').innerHTML='<div class="leader-loading">Click Refresh API to load the latest rankings.</div>';
    $('#leader-note').innerHTML='<span>↗</span> Click Refresh API to load the latest combined guild rankings.';
    return;
  }
  const rows=data.rows.filter(row=>String(row.name).toLocaleLowerCase().includes(query)).slice().sort((a,b)=>{
    if(leaderboardSort.key==='name') return String(a.name).localeCompare(String(b.name),undefined,{sensitivity:'base',numeric:true})*leaderboardSort.direction;
    if(leaderboardSort.key==='guild') return String(a.guild).localeCompare(String(b.guild),undefined,{sensitivity:'base',numeric:true})*leaderboardSort.direction;
    if((a.status==='api-off')!==(b.status==='api-off')) return a.status==='api-off'?1:-1;
    return (Number(a.score)-Number(b.score))*leaderboardSort.direction;
  });
  let visibleRank=0;
  $('#leader-list').innerHTML=rows.map((row,i)=>{
    const name=escapeHtml(row.name);
    const guild=escapeHtml(row.guild||'');
    const apiOff=row.status==='api-off';
    const rank=apiOff?'—':String(++visibleRank).padStart(2,'0');
    const value=apiOff?'API OFF':board==='level'?`${Math.floor(row.score)} LVL`:`${new Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:2}).format(row.score)} coins`;
    const avatar=memberAvatar([row.name,'member','member','',row.uuid]);
    return `<div class="leader-row"><span class="leader-rank">${rank}</span>${avatar}<span class="member-name">${name}</span><span class="leader-guild">${guild}</span><span class="leader-value${apiOff?' api-off-value':''}">${value}<small>${apiOff?'Enable SkyBlock API data':board==='level'?'SkyBlock level':'networth estimate'}</small></span></div>`;
  }).join('')||(query?'<div class="leader-loading">No players match your search.</div>':'<div class="leader-loading">No members have the required profile data available.</div>');
  const unavailable=data.unavailable?` ${data.unavailable} member profiles were unavailable.`:'';
  const note=board==='networth'?'Estimated from each selected profile’s visible data and current market prices.':'Calculated from SkyBlock XP; 100 XP equals one level.';
  $('#leader-note').innerHTML=`<span>↗</span> ${note}${unavailable}`;
}
const wait = ms => new Promise(resolve=>setTimeout(resolve,ms));
async function loadCombinedLeaderboard(metric,force=true,refreshProfiles=force){
  const cached=combinedLeaderboards[metric];
  if(cached&&!force){if(metric===board)renderBoard();return true}
  const requestKey=`combined:${metric}`;
  if(leaderboardRequests.has(requestKey)) return false;
  leaderboardRequests.add(requestKey);
  const isCurrent=()=>metric===board;
  if(isCurrent()){
    updateLeaderboardRefreshControls();
    $('#leader-note').innerHTML=cached
      ? '<span>↗</span> Refreshing both guilds. Your saved rankings stay visible until the refresh finishes.'
      : '<span>↗</span> Loading both guilds from Hypixel…';
    if(!cached) $('#leader-list').innerHTML='<div class="leader-loading">Requesting member profiles…</div>';
  }
  try{
    const started=Date.now();
    const forceFirstRequest=new Set(['fish','cod']);
    while(Date.now()-started<720000){
      const results=await Promise.all(['fish','cod'].map(async guild=>{
        const firstRequest=force&&forceFirstRequest.has(guild);
        if(firstRequest) forceFirstRequest.delete(guild);
        const query=firstRequest?`?refresh=1${refreshProfiles?'':'&profiles=0'}`:force?'?wait=1':'';
        const response=await fetch(`/api/leaderboards/${guild}/${metric}${query}`,{cache:'no-store'});
        return {guild,response,result:await response.json()};
      }));
      const pending=results.filter(item=>item.response.status===202);
      if(pending.length){
        if(isCurrent()){
          const progress=results.map(item=>{
            if(item.response.status!==202) return `${item.guild==='fish'?'Tasty Fish':'Tasty Cod'} ready`;
            const count=item.result.total?`${item.result.processed} of ${item.result.total}`:'loading';
            return `${item.guild==='fish'?'Tasty Fish':'Tasty Cod'} ${count}`;
          }).join(' · ');
          $('#leader-note').innerHTML=`<span>↗</span> Refreshing both guilds: ${escapeHtml(progress)}. Existing rankings stay visible.`;
        }
        await wait(1800);continue;
      }
      const failed=results.find(item=>!item.response.ok);
      if(failed) throw new Error(`${failed.guild==='fish'?'Tasty Fish':'Tasty Cod'}: ${failed.result.error||'Could not load this leaderboard.'}`);
      const generatedAt=Math.min(...results.map(item=>Number(item.result.generatedAt)||Date.now()));
      combinedLeaderboards[metric]=mergeLeaderboardResults(results,generatedAt);
      if(isCurrent()) renderBoard();
      return true;
    }
    throw new Error('This refresh is taking longer than expected. Your saved rankings are still available.');
  }catch(error){
    if(isCurrent()){
      if(combinedLeaderboards[metric]){
        renderBoard();
        $('#leader-note').innerHTML=`<span>!</span> Refresh failed; showing saved data from ${escapeHtml(formatRefreshTime(combinedLeaderboards[metric].generatedAt))}. ${escapeHtml(error.message)}`;
      }else{
        $('#leader-list').innerHTML='<div class="leader-loading">Live rankings could not be loaded.</div>';
        $('#leader-note').innerHTML=`<span>!</span> ${escapeHtml(error.message)}`;
      }
    }
    return false;
  }finally{
    leaderboardRequests.delete(requestKey);
    if(isCurrent()) updateLeaderboardRefreshControls();
  }
}
async function loadGuildRoster(g){
  if(guildRosterRequests.has(g)) return false;
  guildRosterRequests.add(g);
  if(currentGuild===g){updateGuildRefreshControls();$('#guild-data-message').textContent='Refreshing guild roster from Hypixel. Saved members remain visible.';}
  try{
    const response=await fetch(`/api/guilds/${g}?refresh=1`,{cache:'no-store'});
    const result=await response.json();
    if(!response.ok) throw new Error(result.error||'The live guild roster is unavailable.');
    liveGuildData[g]={name:result.guild,count:result.memberCount,updatedAt:Number(result.updatedAt)||Date.now(),members:result.members.map(member=>[member.name,member.rank,'member','',member.uuid])};
    if(currentGuild===g){renderMembers();renderGuildPageMembers();}
    return true;
  }catch(error){
    if(currentGuild===g){$('#guild-data-message').textContent=liveGuildData[g]?`Refresh failed; keeping saved roster from ${formatRefreshTime(liveGuildData[g].updatedAt)}. ${error.message}`:`Could not load the roster. ${error.message}`;}
    return false;
  }finally{
    guildRosterRequests.delete(g);
    if(currentGuild===g) updateGuildRefreshControls();
  }
}
async function refreshAllApiData(){
  if(siteRefreshInProgress) return;
  siteRefreshInProgress=true;
  updateGuildRefreshControls();
  updateLeaderboardRefreshControls();
  updateHypixelStatus();
  try{
    await Promise.all(['fish','cod'].map(loadGuildRoster));
    const levelRefreshed=await loadCombinedLeaderboard('level',true,true);
    await loadCombinedLeaderboard('networth',true,!levelRefreshed);
  }finally{
    siteRefreshInProgress=false;
    updateGuildRefreshControls();
    updateLeaderboardRefreshControls();
    renderMembers();
    renderGuildPageMembers();
    renderBoard();
  }
}
async function loadSavedApiData(){
  if(serverCacheSyncInProgress) return;
  serverCacheSyncInProgress=true;
  try{
    const response=await fetch('/api/cached-data',{cache:'no-store'});
    if(!response.ok) return;
    const saved=await response.json();
    let changed=false;
    for(const guild of ['fish','cod']){
      const cached=saved.guilds?.[guild];
      if(!cached||Number(cached.updatedAt)<=Number(liveGuildData[guild]?.updatedAt||0)) continue;
      liveGuildData[guild]={name:cached.guild,count:cached.memberCount,updatedAt:cached.updatedAt,members:cached.members.map(member=>[member.name,member.rank,'member','',member.uuid])};
      changed=true;
    }
    for(const metric of ['level','networth']){
      const guildResults=saved.leaderboards?.[metric]||{};
      const fish=guildResults.fish;
      const cod=guildResults.cod;
      if(!fish||!cod) continue;
      const generatedAt=Math.min(Number(fish.savedAt),Number(cod.savedAt));
      if(generatedAt<=Number(combinedLeaderboards[metric]?.generatedAt||0)) continue;
      combinedLeaderboards[metric]=mergeLeaderboardResults([
        {guild:'fish',result:fish.data},
        {guild:'cod',result:cod.data}
      ],generatedAt);
      changed=true;
    }
    if(changed){
      renderMembers();
      renderGuildPageMembers();
      renderBoard();
    }
  }catch{/* keep the current page data if the shared server cache is temporarily unavailable */}
  finally{serverCacheSyncInProgress=false}
}
function setGuild(g){currentGuild=g;expanded=false;document.querySelectorAll('.switch').forEach(b=>b.classList.toggle('active',b.dataset.guild===g));document.querySelectorAll('.roster-guild-button').forEach(b=>b.classList.toggle('active',b.dataset.selectGuild===g));renderMembers();renderGuildPageMembers();renderBoard()}
document.querySelectorAll('.switch').forEach(b=>b.addEventListener('click',()=>setGuild(b.dataset.guild)));
document.querySelectorAll('.roster-guild-button').forEach(b=>b.addEventListener('click',()=>setGuild(b.dataset.selectGuild)));
document.querySelectorAll('.guild-card').forEach(c=>c.addEventListener('click',()=>setGuild(c.dataset.guild)));
document.querySelectorAll('.leader-tab').forEach(b=>b.addEventListener('click',()=>{board=b.dataset.board;leaderboardSort={key:'score',direction:-1};document.querySelectorAll('.leader-tab').forEach(t=>t.classList.toggle('active',t===b));renderBoard()}));
$('#leaderboard-refresh').addEventListener('click',refreshAllApiData);
$('#guild-refresh').addEventListener('click',refreshAllApiData);
$('#member-search').addEventListener('input',renderMembers);
$('#guild-member-search').addEventListener('input',renderGuildPageMembers);
$('#leaderboard-search').addEventListener('input',renderBoard);
document.querySelectorAll('.leader-sort-button').forEach(button=>button.addEventListener('click',()=>{
  if(leaderboardSort.key===button.dataset.leaderSort) leaderboardSort.direction*=-1;
  else {leaderboardSort.key=button.dataset.leaderSort;leaderboardSort.direction=1;}
  renderBoard();
}));
document.querySelectorAll('.sort-button').forEach(button=>button.addEventListener('click',()=>{
  if(rosterSort.key===button.dataset.sort) rosterSort.direction*=-1;
  else {rosterSort.key=button.dataset.sort;rosterSort.direction=1;}
  renderGuildPageMembers();
}));
$('#show-members').addEventListener('click',()=>{expanded=!expanded;renderMembers()});
const pageSections={home:['.hero'],guilds:['.guild-section'],leaderboards:['.community-section']};
function showPage(page){
  if(!pageSections[page]) page='home';
  currentPage=page;
  const home=page==='home';
  document.querySelectorAll('main>section').forEach(section=>{section.classList.add('page-view');section.classList.toggle('is-current',pageSections[page].some(selector=>section.matches(selector)));});
  const community=document.querySelector('.community-section');
  community.classList.toggle('guild-roster-only',page==='guilds');
  community.classList.toggle('leaderboard-only',page==='leaderboards');
  document.querySelector('.shell').classList.toggle('home-view',home);
  document.querySelectorAll('.topbar nav a').forEach(link=>link.classList.toggle('nav-active',link.hash==='#'+(page==='leaderboards'?'leaderboards':'guilds')));
  if(home) document.querySelectorAll('.topbar nav a').forEach(link=>link.classList.remove('nav-active'));
  window.scrollTo({top:0,behavior:'smooth'});
}
document.querySelectorAll('.topbar nav a').forEach(link=>link.addEventListener('click',event=>{event.preventDefault();const page=link.hash.slice(1);history.pushState({page},'',`#${page}`);showPage(page)}));
document.querySelector('.brand').addEventListener('click',event=>{event.preventDefault();history.pushState({page:'home'},'','#home');showPage('home')});
window.addEventListener('popstate',()=>showPage(location.hash.slice(1)||'home'));
setInterval(()=>{if(!document.hidden)loadSavedApiData()},15000);
async function updateHypixelStatus(){
  const badge=document.querySelector('#hypixel-status');
  try{
    const response=await fetch('https://status.hypixel.net/api/v2/summary.json',{cache:'no-store'});
    if(!response.ok) throw new Error('Status request failed');
    const data=await response.json();
    const indicator=data.status?.indicator||'unknown';
    const labels={none:'HYPIXEL OPERATIONAL',minor:'HYPIXEL DEGRADED',major:'HYPIXEL OUTAGE',critical:'HYPIXEL OUTAGE',maintenance:'HYPIXEL MAINTENANCE'};
    badge.querySelector('span').textContent=labels[indicator]||'HYPIXEL STATUS UNKNOWN';
    badge.classList.remove('status-good','status-warn','status-bad','status-unknown');
    badge.classList.add(indicator==='none'?'status-good':['minor','maintenance'].includes(indicator)?'status-warn':['major','critical'].includes(indicator)?'status-bad':'status-unknown');
    badge.title=data.status?.description||'Current status from Hypixel’s official status page';
    saveHypixelStatus(badge);
  }catch(error){
    badge.querySelector('span').textContent='VIEW HYPIXEL STATUS';
    badge.classList.remove('status-good','status-warn','status-bad');badge.classList.add('status-unknown');
    badge.title='Could not load live status. Open Hypixel’s official status page.';
    saveHypixelStatus(badge);
  }
}
function saveHypixelStatus(badge){
  const classes=['status-good','status-warn','status-bad','status-unknown'];
  writeStoredData('tasty-hypixel-status-v1',{label:badge.querySelector('span').textContent,statusClass:classes.find(name=>badge.classList.contains(name))||'status-unknown',title:badge.title});
}
function restoreHypixelStatus(){
  const badge=document.querySelector('#hypixel-status');
  const saved=readStoredData('tasty-hypixel-status-v1');
  badge.querySelector('span').textContent=saved.label||'STATUS NOT CHECKED';
  badge.classList.remove('status-good','status-warn','status-bad','status-unknown');
  badge.classList.add(saved.statusClass||'status-unknown');
  if(saved.title) badge.title=saved.title;
}
renderMembers();renderGuildPageMembers();renderBoard();
showPage(location.hash.slice(1)||'home');
loadSavedApiData();
restoreHypixelStatus();
