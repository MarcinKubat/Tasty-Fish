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
    },
    chat: [['21:04','MossyToast','Who’s down for a dungeon run?','gold'],['21:05','KoiPond','I’m in, just grabbing pots','teal'],['21:06','SoupEnjoyer','omw!','rose'],['21:08','b0bafish','party is up 🐟','gold']]
  },
  cod: {
    name: 'Tasty Cod', online: 11, count: 74,
    members: [['CrispyCod','Guild Master','online','aqua'],['DeepFryer','Captain','online',''],['SaltedBait','Captain','away','purple'],['LemonSlice','Elite','online','rose'],['ReefRunner','Elite','online','aqua'],['TinyTrawler','Member','online','']],
    boards: {
      skill: [['CrispyCod','57.91','skill avg','aqua'],['DeepFryer','55.08','skill avg',''],['LemonSlice','53.44','skill avg','rose'],['SaltedBait','51.29','skill avg','purple'],['ReefRunner','48.63','skill avg','aqua']],
      slayer: [['DeepFryer','126.3M','slayer XP',''],['CrispyCod','118.9M','slayer XP','aqua'],['SaltedBait','92.7M','slayer XP','purple'],['ReefRunner','76.5M','slayer XP','aqua'],['LemonSlice','70.1M','slayer XP','rose']],
      networth: [['CrispyCod','16.4B','networth','aqua'],['SaltedBait','12.6B','networth','purple'],['DeepFryer','10.9B','networth',''],['LemonSlice','8.4B','networth','rose'],['ReefRunner','7.2B','networth','aqua']]
    },
    chat: [['21:02','CrispyCod','Fishing event in 5?','gold'],['21:03','LemonSlice','I’ll bring the chum','rose'],['21:05','DeepFryer','cod crew assemble','teal'],['21:07','SaltedBait','🫡 ready','gold']]
  }
};
let currentGuild = 'fish';
let board = 'skill';
let expanded = false;
let rosterSort = { key: 'rank', direction: -1 };
const liveGuildData = {};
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
  const data = guildData[currentGuild]; const query = $('#member-search').value.toLowerCase();
  const members = data.members.filter(m=>m[0].toLowerCase().includes(query));
  $('#member-list').innerHTML = members.slice(0, expanded ? 20 : 5).map(m=>`<div class="member-row"><div class="avatar ${m[3]}">${initials(m[0])}</div><div><div class="member-name">${m[0]}</div><div class="member-rank">${m[1]}</div></div><span class="member-status ${m[2]==='online'?'online':''}">${m[2]==='online'?'● ONLINE':'◌ AWAY'}</span></div>`).join('') || '<div class="member-row">No members found.</div>';
  $('#online-count').textContent=data.online;
  document.querySelectorAll('.guild-card').forEach(card=>{card.classList.toggle('selected',card.dataset.guild===currentGuild);card.querySelector('.member-num').textContent=guildData[card.dataset.guild].count});
  $('#show-members').innerHTML=expanded?'SHOW FEWER MEMBERS <span>↑</span>':'SHOW ALL MEMBERS <span>↓</span>';
}
function renderGuildPageMembers(){
  const data=liveGuildData[currentGuild] || guildData[currentGuild];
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
  const live=Boolean(liveGuildData[currentGuild]);
  const count=$('#guild-online-count').parentElement;
  count.innerHTML=live?`<b id="guild-online-count">${data.count}</b> MEMBERS`:`<i class="online-dot"></i><b id="guild-online-count">${data.online}</b> online`;
  $('#guild-data-message').textContent=live?'Live guild roster from Hypixel.':'Preview names until the Hypixel key is connected.';
  document.querySelectorAll('.sort-button').forEach(button=>{
    const selected=button.dataset.sort===rosterSort.key;
    button.setAttribute('aria-sort',selected?(rosterSort.direction===1?'ascending':'descending'):'none');
    button.querySelector('.sort-arrow').textContent=selected?(rosterSort.direction===1?'↑':'↓'):'↕';
  });
  $('#guild-member-list').innerHTML=members.map(m=>`<div class="member-row">${memberAvatar(m)}<div class="guild-player-name">${escapeHtml(m[0])}</div><span class="guild-rank-badge">${escapeHtml(m[1])}</span></div>`).join('')||'<div class="member-row">No members found.</div>';
}
function renderBoard(){
  const rows=guildData[currentGuild].boards[board];
  $('#leader-list').innerHTML=rows.map((r,i)=>`<div class="leader-row"><span class="leader-rank">0${i+1}</span><div class="avatar ${r[3]}">${initials(r[0])}</div><span class="member-name">${r[0]}</span><span class="leader-value">${r[1]}<small>${r[2]}</small></span></div>`).join('');
}
function renderChat(){
  const data=guildData[currentGuild];
  $('#chat-guild-title').innerHTML=`${data.name} <span>Guild Chat</span>`;
  $('#chat-messages').innerHTML=data.chat.map(m=>`<div class="chat-message"><span class="chat-time">${m[0]}</span><div><div class="chat-user ${m[3]}">${m[1]}</div><div class="chat-text">${m[2]}</div></div></div>`).join('');
}
async function loadGuildRoster(g){
  if(liveGuildData[g]) return;
  if(currentGuild===g){$('#guild-data-message').textContent='Refreshing the guild roster from Hypixel.';}
  try{
    const response=await fetch(`/api/guilds/${g}`,{cache:'no-store'});
    const result=await response.json();
    if(!response.ok) throw new Error(result.error||'The live guild roster is unavailable.');
    liveGuildData[g]={name:result.guild,count:result.memberCount,members:result.members.map(member=>[member.name,member.rank,'member','',member.uuid])};
    if(currentGuild===g){renderGuildPageMembers();}
  }catch(error){
    if(currentGuild===g){$('#guild-data-message').textContent='Live roster unavailable. Check the Railway API key variable for this guild and the deployment.';}
  }
}
function setGuild(g){currentGuild=g;expanded=false;document.querySelectorAll('.switch').forEach(b=>b.classList.toggle('active',b.dataset.guild===g));document.querySelectorAll('.roster-guild-button').forEach(b=>b.classList.toggle('active',b.dataset.selectGuild===g));renderMembers();renderGuildPageMembers();renderBoard();renderChat();loadGuildRoster(g)}
document.querySelectorAll('.switch').forEach(b=>b.addEventListener('click',()=>setGuild(b.dataset.guild)));
document.querySelectorAll('.roster-guild-button').forEach(b=>b.addEventListener('click',()=>setGuild(b.dataset.selectGuild)));
document.querySelectorAll('.guild-card').forEach(c=>c.addEventListener('click',()=>setGuild(c.dataset.guild)));
document.querySelectorAll('.leader-tab').forEach(b=>b.addEventListener('click',()=>{board=b.dataset.board;document.querySelectorAll('.leader-tab').forEach(t=>t.classList.toggle('active',t===b));renderBoard()}));
$('#member-search').addEventListener('input',renderMembers);
$('#guild-member-search').addEventListener('input',renderGuildPageMembers);
document.querySelectorAll('.sort-button').forEach(button=>button.addEventListener('click',()=>{
  if(rosterSort.key===button.dataset.sort) rosterSort.direction*=-1;
  else {rosterSort.key=button.dataset.sort;rosterSort.direction=1;}
  renderGuildPageMembers();
}));
$('#show-members').addEventListener('click',()=>{expanded=!expanded;renderMembers()});
const pageSections={home:['.hero','.guild-section','.community-section','.chat-section','.join-strip'],guilds:['.guild-section'],leaderboards:['.community-section'],'guild-chat':['.chat-section']};
function showPage(page){
  if(!pageSections[page]) page='home';
  const home=page==='home';
  document.querySelectorAll('main>section').forEach(section=>{section.classList.add('page-view');section.classList.toggle('is-current',pageSections[page].some(selector=>section.matches(selector)));});
  const community=document.querySelector('.community-section');
  community.classList.toggle('guild-roster-only',page==='guilds');
  community.classList.toggle('leaderboard-only',page==='leaderboards');
  document.querySelector('.shell').classList.toggle('home-view',home);
  document.querySelectorAll('.topbar nav a').forEach(link=>link.classList.toggle('nav-active',link.hash==='#'+(page==='leaderboards'?'leaderboards':page==='guild-chat'?'guild-chat':'guilds')));
  if(home) document.querySelectorAll('.topbar nav a').forEach(link=>link.classList.remove('nav-active'));
  window.scrollTo({top:0,behavior:'smooth'});
}
document.querySelectorAll('.topbar nav a').forEach(link=>link.addEventListener('click',event=>{event.preventDefault();const page=link.hash.slice(1);history.pushState({page},'',`#${page}`);showPage(page)}));
document.querySelector('.brand').addEventListener('click',event=>{event.preventDefault();history.pushState({page:'home'},'','#home');showPage('home')});
window.addEventListener('popstate',()=>showPage(location.hash.slice(1)||'home'));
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
  }catch(error){
    badge.querySelector('span').textContent='VIEW HYPIXEL STATUS';
    badge.classList.remove('status-good','status-warn','status-bad');badge.classList.add('status-unknown');
    badge.title='Could not load live status. Open Hypixel’s official status page.';
  }
}
updateHypixelStatus();setInterval(updateHypixelStatus,60000);
renderMembers();renderGuildPageMembers();renderBoard();renderChat();
showPage(location.hash.slice(1)||'home');
loadGuildRoster(currentGuild);
