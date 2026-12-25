'use strict';

const DEFAULT_GOALS = [
  { id:'relocation', name:'Relocation', target:400000, funded:0, optional:false, cadence:'monthly', icon:'⌂' },
  { id:'laptop', name:'Laptop', target:150000, funded:0, optional:false, cadence:'monthly', icon:'▣' },
  { id:'solar', name:'Solar setup', target:450000, funded:0, optional:true, cadence:'manual', icon:'☼' },
  { id:'household', name:'Household & personal', target:100000, funded:0, optional:false, cadence:'monthly', icon:'◇' }
];
const DEFAULT_BUCKETS = [
  { id:'general', name:'General savings', balance:0, icon:'◎' },
  { id:'emergency', name:'Emergency fund', balance:0, icon:'✳' },
  { id:'weekly', name:'Weekly savings', balance:0, icon:'◷' },
  { id:'monthly', name:'Monthly savings', balance:0, icon:'▦' }
];
const CATEGORIES = [
  {name:'Transport',icon:'↗',color:'#6d91b1'},
  {name:'Food',icon:'◒',color:'#d69b65'},
  {name:'Airtime & data',icon:'⌁',color:'#8b86b5'},
  {name:'Household & groceries',icon:'⌂',color:'#6e9b79'},
  {name:'Personal care',icon:'✧',color:'#bd8aa9'},
  {name:'Bills',icon:'▤',color:'#8193a3'},
  {name:'Miscellaneous',icon:'•••',color:'#9a9e91'}
];
const INCOME_SOURCES = ['Salary','Overtime','Allowance','Prop-firm payout','Other income'];
const STORE_KEY = 'elfuego_wealth_v1';
let state = null;
let activeView = 'home';
let entryMode = 'expense';
let currentFilter = 'all';
let activeReportTab = 'overview';
let toastTimer = null;

const $ = (selector, root=document) => root.querySelector(selector);
const $$ = (selector, root=document) => [...root.querySelectorAll(selector)];
const localDate = () => { const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const safeNumber = value => Number.isFinite(Number(value)) ? Number(value) : 0;
const uid = prefix => `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,7)}`;

function normaliseDescription(value){return String(value||'').toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim().replace(/\s+/g,' ');}
function upsertDescription(library,category,label,countUse=true){const clean=String(label||'').trim().replace(/\s+/g,' ').slice(0,70);if(!clean)return;const normalized=normaliseDescription(clean);if(!normalized)return;let item=library.find(x=>x.category===category&&normaliseDescription(x.label)===normalized);if(!item){item={id:uid('desc'),category,label:clean,normalized,useCount:0,lastUsedAt:null};library.push(item);}if(countUse){item.useCount=(item.useCount||0)+1;item.lastUsedAt=new Date().toISOString();}return item;}
function editDistance(a,b){const row=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){let prev=row[0];row[0]=i;for(let j=1;j<=b.length;j++){const old=row[j];row[j]=Math.min(row[j]+1,row[j-1]+1,prev+(a[i-1]===b[j-1]?0:1));prev=old;}}return row[b.length];}
function scoreDescription(query,label){const q=normaliseDescription(query),v=normaliseDescription(label);if(!q||!v)return 0;if(q.length===1)return v.split(' ').some(w=>w.startsWith(q))?62:0;if(v===q)return 120;if(v.startsWith(q))return 108;const words=v.split(' ');if(words.some(w=>w.startsWith(q)))return 104;if(words.includes(q))return 112;if(v.includes(q))return 94;const qWords=q.split(' ');if(qWords.some(w=>words.some(x=>x===w||x.startsWith(w)||w.startsWith(x))))return 84;if(q.length>=3){const best=Math.min(...words.map(w=>editDistance(q,w)));if(best===1)return 78;if(best===2&&q.length>=6)return 65;}return 0;}
function getDescriptionSuggestions(category,query){const q=normaliseDescription(query);if(!q)return [];return (state.descriptionLibrary||[]).filter(x=>x.category===category).map(x=>({...x,score:scoreDescription(q,x.label)})).filter(x=>x.score>=(q.length===1?62:78)).sort((a,b)=>b.score-a.score||(b.useCount||0)-(a.useCount||0)||(Date.parse(b.lastUsedAt||0)-Date.parse(a.lastUsedAt||0))).slice(0,q.length===1?1:3);}
function rememberExpenseDescription(category,label){if(!label)return;upsertDescription(state.descriptionLibrary||(state.descriptionLibrary=[]),category,label,true);}

function freshState(){
  return {
    version:1,
    profile:{name:'',currency:'NGN',baseSalary:275000,overtimeRate:1200},
    openingBalance:0,
    transactions:[],
    descriptionLibrary:[],
    customCategories:[],
    savingsBuckets:structuredClone(DEFAULT_BUCKETS),
    goals:structuredClone(DEFAULT_GOALS),
    spendingLimits:{},
    lastBackupAt:null,
    backupReminderSnoozedUntil:null,
    createdAt:new Date().toISOString(),
    updatedAt:new Date().toISOString()
  };
}

function openDatabase(){
  return new Promise((resolve,reject)=>{
    if(!('indexedDB' in window)){ reject(new Error('IndexedDB unavailable')); return; }
    const request=indexedDB.open('ELFuegoWealthDB',1);
    request.onupgradeneeded=()=>{ const db=request.result; if(!db.objectStoreNames.contains('workspace')) db.createObjectStore('workspace'); };
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error || new Error('Could not open local database'));
  });
}
async function loadState(){
  try{
    const db=await openDatabase();
    const value=await new Promise((resolve,reject)=>{const tx=db.transaction('workspace','readonly');const req=tx.objectStore('workspace').get('main');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
    db.close();
    if(value) return normaliseState(value);
    try{const raw=localStorage.getItem(STORE_KEY);if(raw)return normaliseState(JSON.parse(raw));}catch(_){}
  }catch(error){
    try{const raw=localStorage.getItem(STORE_KEY);if(raw)return normaliseState(JSON.parse(raw));}catch(_){}
  }
  return freshState();
}
function normaliseState(value){
  const base=freshState();
  const s={...base,...value};
  s.profile={...base.profile,...(value.profile||{})};
  s.transactions=Array.isArray(value.transactions)?value.transactions.filter(t=>t&&typeof t==='object'&&Number(t.amount)>=0).map(t=>{
    const legacyCategory=String(t.category||'');
    if(['Medication & pharmacy','Health'].includes(legacyCategory))return {...t,category:'Personal care'};
    return t;
  }):[];
  s.descriptionLibrary=Array.isArray(value.descriptionLibrary)?value.descriptionLibrary.filter(x=>x&&typeof x.category==='string'&&typeof x.label==='string').map(x=>({...x,id:x.id||uid('desc'),category:x.category,label:x.label.slice(0,70),normalized:normaliseDescription(x.label),useCount:Math.max(1,safeNumber(x.useCount)),lastUsedAt:x.lastUsedAt||null})):[];
  // Seed suggestions from historical expenses without changing any historical transaction.
  (Array.isArray(s.transactions)?s.transactions:[]).forEach(t=>{if((t.kind==='expense'||t.kind==='goalPurchase')&&t.category&&t.description)upsertDescription(s.descriptionLibrary,t.category,t.description,false);});
  s.customCategories=Array.isArray(value.customCategories)?value.customCategories.filter(c=>c&&typeof c.name==='string'&&!['Medication & pharmacy','Health'].includes(c.name)).map(c=>({name:c.name.slice(0,35),icon:'◇',color:'#9a9e91'})):[];
  s.goals=Array.isArray(value.goals)?value.goals.map(g=>({...g,funded:Math.max(0,safeNumber(g.funded)),target:Math.max(0,safeNumber(g.target)),optional:!!g.optional,cadence:['manual','daily','weekly','monthly'].includes(g.cadence)?g.cadence:'manual'})):base.goals;
  s.savingsBuckets=Array.isArray(value.savingsBuckets)?value.savingsBuckets.map(b=>({...b,balance:Math.max(0,safeNumber(b.balance))})):base.savingsBuckets;
  s.spendingLimits=value.spendingLimits&&typeof value.spendingLimits==='object'?Object.fromEntries(Object.entries(value.spendingLimits).map(([k,v])=>[k,Math.max(0,safeNumber(v))]).filter(([,v])=>v>0)):{};
  for(const legacy of ['Medication & pharmacy','Health']){if(s.spendingLimits[legacy]){s.spendingLimits['Personal care']=(s.spendingLimits['Personal care']||0)+s.spendingLimits[legacy];delete s.spendingLimits[legacy];}}
  s.lastBackupAt=value.lastBackupAt||null;s.backupReminderSnoozedUntil=value.backupReminderSnoozedUntil||null;
  s.openingBalance=Math.max(0,safeNumber(value.openingBalance));
  return s;
}
async function persist(){
  state.updatedAt=new Date().toISOString();
  try{
    const db=await openDatabase();
    await new Promise((resolve,reject)=>{const tx=db.transaction('workspace','readwrite');tx.objectStore('workspace').put(state,'main');tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});
    db.close();
  }catch(error){
    try{localStorage.setItem(STORE_KEY,JSON.stringify(state));}catch(_){showToast('Storage is full. Export a backup and remove some older data.');throw error;}
  }
}
function allCategories(){return [...CATEGORIES,...(state.customCategories||[])];}
function currency(){return state.profile.currency||'NGN';}
function money(value,compact=false){
  const n=safeNumber(value);
  try{return new Intl.NumberFormat('en-NG',{style:'currency',currency:currency(),maximumFractionDigits:compact?0:2,notation:compact?'compact':'standard'}).format(n);}catch(_){return `${currency()} ${n.toLocaleString()}`;}
}
function formatDate(date){
  const d=new Date(`${date}T12:00:00`);
  if(Number.isNaN(d.getTime()))return date||'';
  return new Intl.DateTimeFormat('en-NG',{day:'numeric',month:'short',year:'numeric'}).format(d);
}
function dateKey(date){return new Date(`${date}T12:00:00`).getTime()||0;}
function startOfMonth(date=new Date()){return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-01`;}
function isThisMonth(date){return typeof date==='string'&&date.slice(0,7)===localDate().slice(0,7);}
function currentMonthTransactions(){return state.transactions.filter(t=>isThisMonth(t.date));}
function getBalances(){
  let available=state.openingBalance;
  state.transactions.forEach(t=>{
    const amount=safeNumber(t.amount);
    if(t.kind==='income')available+=amount;
    else if(t.kind==='expense')available-=amount;
    else if(t.kind==='allocate')available-=amount;
    else if(t.kind==='withdraw')available+=amount;
    else if(t.kind==='goalPurchase')available-=Math.max(0,amount-safeNumber(t.fundedPart));
  });
  const savings=state.savingsBuckets.reduce((a,b)=>a+safeNumber(b.balance),0);
  const goals=state.goals.reduce((a,g)=>a+safeNumber(g.funded),0);
  return {available,savings,goals,held:savings+goals,total:available+savings+goals};
}
function transactionEffect(t){
  if(t.kind==='income')return 'income';
  if(t.kind==='expense'||t.kind==='goalPurchase')return 'expense';
  return 'transfer';
}
function spentTotal(items){return items.reduce((a,t)=>a+((t.kind==='expense'||t.kind==='goalPurchase')?safeNumber(t.amount):0),0);}
function incomeTotal(items){return items.reduce((a,t)=>a+(t.kind==='income'?safeNumber(t.amount):0),0);}
function svgIcon(name){return `<svg class="icon-svg" aria-hidden="true"><use href="#i-${name}"></use></svg>`;}
function iconFor(t){
  if(t.kind==='income')return svgIcon('income');
  if(t.kind==='allocate'||t.kind==='withdraw')return svgIcon('transfer');
  if(t.kind==='goalPurchase')return svgIcon('target');
  const category=t.category==='Food'?'food':t.category==='Transport'?'car':String(t.category||'').toLowerCase().includes('airtime')?'phone':t.category==='Health'?'target':t.category==='Personal care'?'wallet':t.category==='Bills'?'wallet':t.category==='Household & groceries'?'house':'wallet';
  return svgIcon(category);
}
function goalIconKey(name=''){
  const value=String(name).toLowerCase();
  if(value.includes('relocat')||value.includes('house')||value.includes('home'))return 'house';
  if(value.includes('laptop')||value.includes('computer'))return 'laptop';
  if(value.includes('solar'))return 'sun';
  if(value.includes('emergency'))return 'shield';
  if(value.includes('saving'))return 'wallet';
  return 'target';
}
function titleFor(t){
  if(t.kind==='income')return t.sourceDetail?`${t.source||'Income'} · ${t.sourceDetail}`:(t.source||'Income');
  if(t.kind==='allocate')return `Saved to ${t.destinationName||'savings'}`;
  if(t.kind==='withdraw')return `Withdrawal from ${t.destinationName||'savings'}`;
  if(t.kind==='goalPurchase')return `${t.goalName||'Goal'} purchase`;
  if(['Food','Transport'].includes(t.category)&&t.subcategory)return t.description?`${t.subcategory} · ${t.description}`:t.subcategory;
  return t.description||t.category||'Expense';
}
function subtitleFor(t){
  if(t.kind==='income')return t.note||'Money received';
  if(t.kind==='allocate')return t.note||'Transfer to savings or goal';
  if(t.kind==='withdraw')return t.note||'Moved back to available balance';
  const bits=[t.category,t.isStockUp?'Stock-up / bulk purchase':'',t.note].filter(Boolean);
  return bits.join(' · ')||'Purchase';
}
function transactionHtml(t,showDelete=false){
  const effect=transactionEffect(t);
  const prefix=effect==='income'?'+':effect==='expense'?'−':t.kind==='withdraw'?'+':'−';
  const amountClass=effect==='income'||t.kind==='withdraw'?'tx-positive':effect==='expense'?'tx-negative':'';
  const label=effect==='income'?'Income':effect==='expense'?'Expense':'Transfer';
  const rightAmount=(t.kind==='goalPurchase'&&safeNumber(t.fundedPart)>0)?`${money(t.amount)} <small>${money(t.fundedPart)} from goal</small>`:`${prefix}${money(t.amount)}`;
  return `<div class="transaction-row" data-id="${escapeHtml(t.id)}"><span class="tx-icon ${effect==='income'?'tx-income':effect==='expense'?'tx-expense':'tx-transfer'}">${iconFor(t)}</span><div class="tx-copy"><strong>${escapeHtml(titleFor(t))}</strong><small>${escapeHtml(subtitleFor(t))}</small></div><div class="tx-amount"><strong class="${amountClass}">${rightAmount}</strong><small>${formatDate(t.date)} · ${label}</small></div>${showDelete?`<button class="tx-delete" data-delete="${escapeHtml(t.id)}" aria-label="Delete transaction">×</button>`:''}</div>`;
}
function escapeHtml(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function setView(view){
  if(!['home','activity','goals','reports','settings'].includes(view))return;
  activeView=view;
  $$('.view').forEach(el=>el.classList.toggle('active',el.id===`view-${view}`));
  $$('[data-view]').forEach(el=>el.classList.toggle('active',el.dataset.view===view));
  const labels={home:'Overview',activity:'Activity',goals:'Goals',reports:'Insights',settings:'Settings'};
  $('#pageName').textContent=labels[view];
  if(view==='activity')renderActivity();
  if(view==='goals')renderGoals();
  if(view==='reports')renderReports();
  if(view==='settings')fillSettings();
  window.scrollTo({top:0,behavior:'smooth'});
}
function showToast(message){const el=$('#toast');el.textContent=message;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2600);}
function render(){
  renderHome();
  if(activeView==='activity')renderActivity();
  if(activeView==='goals')renderGoals();
  if(activeView==='reports')renderReports();
  if(activeView==='settings')fillSettings();
  const today=new Date();$('#todayLabel').textContent=new Intl.DateTimeFormat('en-NG',{weekday:'long',day:'numeric',month:'long'}).format(today).toUpperCase();
  const greeting=today.getHours()<12?'Good morning':today.getHours()<17?'Good afternoon':'Good evening';
  $('#view-home h1').innerHTML=`Your money<span class="heading-period">.</span>`;
}
function renderHome(){
  const balances=getBalances();
  $('#availableBalance').textContent=money(balances.available);
  $('#totalAllocated').textContent=money(balances.held);
  const allocationTotal=Math.max(0,balances.available)+balances.savings+balances.goals||1;
  $('#allocationAvailable').style.width=`${Math.max(0,balances.available)/allocationTotal*100}%`;
  $('#allocationSavings').style.width=`${balances.savings/allocationTotal*100}%`;
  $('#allocationGoals').style.width=`${balances.goals/allocationTotal*100}%`;
  const month=currentMonthTransactions();
  const inc=incomeTotal(month),out=spentTotal(month),net=inc-out;
  $('#monthIncome').textContent=money(inc,true);$('#monthExpense').textContent=money(out,true);$('#monthNet').textContent=money(net,true);
  $('#monthNet').style.color=net<0?'var(--red)':'var(--green)';
  const latest=[...state.transactions].sort((a,b)=>dateKey(b.date)-dateKey(a.date)||String(b.id).localeCompare(String(a.id))).slice(0,5);
  $('#recentTransactions').innerHTML=latest.length?latest.map(t=>transactionHtml(t)).join(''):`<div class="empty-state compact"><span class="empty-icon">${svgIcon('activity')}</span><strong>No activity yet</strong><p>Your income and spending will appear here.</p><button class="text-button" data-open="income">Record your first income ${svgIcon('arrow')}</button></div>`;
  renderSpending(month);
  renderHomeLimitAlerts();
  const goals=state.goals.filter(g=>!g.archived).slice(0,4);
  $('#goalPreview').innerHTML=goals.map(g=>goalMiniHtml(g)).join('')||'<div class="legend-empty">Add a goal to start tracking something important.</div>';
}
function renderSpending(items){
  const groups={};items.forEach(t=>{if(t.kind==='expense'||t.kind==='goalPurchase'){const name=t.category==='Food'&&t.subcategory?t.subcategory:(t.category||'Miscellaneous');groups[name]=(groups[name]||0)+safeNumber(t.amount);}});
  const entries=Object.entries(groups).sort((a,b)=>b[1]-a[1]);const total=entries.reduce((a,x)=>a+x[1],0);
  $('#donutTotal').textContent=money(total,true);
  const colors=entries.map(([name])=>CATEGORIES.find(c=>c.name===name||((name==='Eat outside'||name==='Cooked at home')&&c.name==='Food'))?.color||'#9a9e91');
  let degrees=0;const segments=entries.map(([,value],i)=>{const part=total?value/total*360:0;const start=degrees;degrees+=part;return `${colors[i]} ${start}deg ${degrees}deg`;});
  $('#spendingDonut').style.background=segments.length?`conic-gradient(${segments.join(',')})`:'conic-gradient(var(--raised) 0deg 360deg)';
  $('#spendingLegend').innerHTML=entries.slice(0,4).map(([name,value],i)=>`<div class="legend-row"><i class="legend-dot" style="background:${colors[i]}"></i><span>${escapeHtml(name)}</span><strong>${total?Math.round(value/total*100):0}%</strong></div>`).join('')||'<div class="legend-empty">Category breakdown appears after your first expense.</div>';
}
function goalMiniHtml(g){const pct=g.target?Math.min(100,g.funded/g.target*100):0;return `<div class="goal-mini"><div class="goal-mini-top"><span class="goal-mini-icon">${svgIcon(goalIconKey(g.name))}</span><small>${Math.round(pct)}%</small></div><strong>${escapeHtml(g.name)}</strong><span class="goal-target">of ${money(g.target,true)}</span><div class="progress-track"><div class="progress-fill" style="--fill:${pct/100}"></div></div><div class="progress-label"><span>${money(g.funded,true)} saved</span><span>${money(Math.max(0,g.target-g.funded),true)} to go</span></div></div>`;}
function renderActivity(){
  let list=[...state.transactions].sort((a,b)=>dateKey(b.date)-dateKey(a.date)||String(b.id).localeCompare(String(a.id)));
  const query=($('#activitySearch')?.value||'').trim().toLowerCase();
  if(currentFilter==='income')list=list.filter(t=>t.kind==='income');
  if(currentFilter==='expense')list=list.filter(t=>t.kind==='expense'||t.kind==='goalPurchase');
  if(currentFilter==='transfer')list=list.filter(t=>t.kind==='allocate'||t.kind==='withdraw');
  if(query)list=list.filter(t=>[titleFor(t),subtitleFor(t),t.category,t.source,t.note,t.goalName].join(' ').toLowerCase().includes(query));
  $('#activityCount').textContent=`${list.length} ${list.length===1?'record':'records'}`;
  if(!list.length){$('#allTransactions').innerHTML=`<div class="empty-state"><span class="empty-icon">${svgIcon('activity')}</span><strong>No matching activity</strong><p>Try another search or record a transaction.</p></div>`;return;}
  const groups={};list.forEach(t=>(groups[t.date]??=[]).push(t));
  $('#allTransactions').innerHTML=Object.entries(groups).map(([date,items])=>`<div class="date-group"><div class="date-heading">${formatDate(date).toUpperCase()}</div>${items.map(t=>transactionHtml(t,true)).join('')}</div>`).join('');
}
function renderGoals(){
  const active=state.goals.filter(g=>!g.archived);const total=active.reduce((a,g)=>a+g.funded,0);const target=active.reduce((a,g)=>a+g.target,0);const coreTarget=active.filter(g=>!g.optional).reduce((a,g)=>a+g.target,0);const bucketTotal=state.savingsBuckets.reduce((a,b)=>a+b.balance,0);
  $('#goalPlanCaption').innerHTML=`Main projects <strong>${money(coreTarget,true)}</strong> · Including minor projects <strong>${money(target,true)}</strong>`;
  $('#goalTotalFunded').textContent=money(total,true);$('#bucketTotal').textContent=money(bucketTotal,true);$('#goalProgressOverall').textContent=`${target?Math.round(total/target*100):0}%`;$('#goalProgressCaption').textContent=`${active.length} active ${active.length===1?'goal':'goals'}`;
  const goalCard=g=>{const pct=g.target?Math.min(100,g.funded/g.target*100):0;const cadenceLabel=({manual:'As needed',daily:'Daily',weekly:'Weekly',monthly:'Monthly'})[g.cadence||'manual'];return `<article class="goal-card"><div class="goal-card-header"><span class="goal-card-icon">${svgIcon(goalIconKey(g.name))}</span><span class="optional-tag">${g.optional?'Minor project':'Main project'}</span></div><h3>${escapeHtml(g.name)}</h3><span class="goal-target">Target · ${money(g.target)}</span><div class="goal-numbers"><strong>${money(g.funded,true)}</strong><span>${Math.round(pct)}% funded</span></div><div class="progress-track"><div class="progress-fill" style="--fill:${pct/100}"></div></div><div class="goal-card-footer"><span>${money(Math.max(0,g.target-g.funded),true)} remaining · ${cadenceLabel} plan</span><div class="goal-card-actions"><button data-edit-goal="${escapeHtml(g.id)}">Edit</button><button data-delete-goal="${escapeHtml(g.id)}">Delete</button><button data-fund-goal="${escapeHtml(g.id)}">＋ Add funds</button>${g.funded>0?`<button data-withdraw-goal="${escapeHtml(g.id)}">Withdraw</button>`:''}</div></div></article>`;};
  const mainGoals=active.filter(g=>!g.optional),minorGoals=active.filter(g=>g.optional);
  $('#goalCards').innerHTML=(mainGoals.length?`<div class="goal-group"><div class="goal-group-heading"><strong>Major projects</strong><small>Longer-term financial priorities</small></div><div class="goal-card-grid">${mainGoals.map(goalCard).join('')}</div></div>`: '')+(minorGoals.length?`<div class="goal-group"><div class="goal-group-heading"><strong>Minor projects</strong><small>Flexible purchases and smaller goals</small></div><div class="goal-card-grid">${minorGoals.map(goalCard).join('')}</div></div>`: '')||'<div class="legend-empty">No active goals. Add one when you are ready.</div>';
  $('#savingsBuckets').innerHTML=state.savingsBuckets.map(b=>`<div class="bucket-row"><span class="bucket-icon">${svgIcon('wallet')}</span><div class="bucket-copy"><strong>${escapeHtml(b.name)}</strong><small>Savings balance</small></div><strong>${money(b.balance)}</strong><button data-withdraw="${escapeHtml(b.id)}">Withdraw</button></div>`).join('')||'<div class="legend-empty">No savings buckets yet.</div>';
}
function dateString(date){return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;}
function shiftDate(date,days){const next=new Date(date.getFullYear(),date.getMonth(),date.getDate()+days,12);return next;}
function firstOfMonth(date){return new Date(date.getFullYear(),date.getMonth(),1,12);}
function lastOfMonth(date){return new Date(date.getFullYear(),date.getMonth()+1,0,12);}
function reportRange(){
  const period=$('#reportPeriod')?.value||'month';
  const today=new Date();today.setHours(12,0,0,0);
  const monday=shiftDate(today,-((today.getDay()+6)%7));
  let start,end,label;
  if(period==='week'){start=monday;end=today;label='This week';}
  else if(period==='lastWeek'){end=shiftDate(monday,-1);start=shiftDate(end,-6);label='Last week';}
  else if(period==='month'){start=firstOfMonth(today);end=today;label='This month';}
  else if(period==='lastMonth'){const anchor=new Date(today.getFullYear(),today.getMonth()-1,1,12);start=firstOfMonth(anchor);end=lastOfMonth(anchor);label=new Intl.DateTimeFormat('en-NG',{month:'long',year:'numeric'}).format(anchor);}
  else if(period==='year'){start=new Date(today.getFullYear(),0,1,12);end=today;label=`Year to date · ${today.getFullYear()}`;}
  else if(period==='custom'){
    const startInput=$('#reportStartDate'),endInput=$('#reportEndDate');
    if(startInput&&!startInput.value)startInput.value=dateString(firstOfMonth(today));
    if(endInput&&!endInput.value)endInput.value=dateString(today);
    const startValue=startInput?.value||dateString(firstOfMonth(today));
    const endValue=endInput?.value||dateString(today);
    if(startValue>endValue)return {start:startValue,end:endValue,label:'Invalid date range',valid:false,period};
    start=new Date(`${startValue}T12:00:00`);end=new Date(`${endValue}T12:00:00`);
    label=`${formatDate(startValue)} – ${formatDate(endValue)}`;
  }else{
    const dates=state.transactions.map(t=>t.date).filter(Boolean).sort();
    start=dates.length?new Date(`${dates[0]}T12:00:00`):today;end=today;label='All recorded time';
  }
  return {start:dateString(start),end:dateString(end),label,valid:true,period};
}
function reportTransactions(){
  const range=reportRange();
  if(!range.valid)return [];
  return state.transactions.filter(t=>typeof t.date==='string'&&t.date>=range.start&&t.date<=range.end);
}
function expenseTransactions(list){return list.filter(t=>t.kind==='expense'||t.kind==='goalPurchase');}
function buildReportBuckets(range){
  if(!range.valid)return [];
  const start=new Date(`${range.start}T12:00:00`),end=new Date(`${range.end}T12:00:00`);
  const days=Math.max(1,Math.round((end-start)/86400000)+1),buckets=[];
  const add=(a,b,label)=>buckets.push({start:dateString(a),end:dateString(b),label});
  if(range.period==='all'){
    const monthKeys=[...new Set(state.transactions.map(t=>t.date?.slice(0,7)).filter(Boolean))].sort().slice(-6);
    monthKeys.forEach(key=>{const [y,m]=key.split('-').map(Number);const a=new Date(y,m-1,1,12),b=lastOfMonth(a);add(a,b,new Intl.DateTimeFormat('en-NG',{month:'short',year:'2-digit'}).format(a));});
  }else if(days<=14){
    for(let d=new Date(start);d<=end;d=shiftDate(d,1))add(d,d,new Intl.DateTimeFormat('en-NG',{weekday:'short',day:'numeric'}).format(d));
  }else if(days<=70){
    for(let a=new Date(start);a<=end;a=shiftDate(a,7)){const b=new Date(Math.min(end.getTime(),shiftDate(a,6).getTime()));add(a,b,`${a.getDate()}–${b.getDate()} ${new Intl.DateTimeFormat('en-NG',{month:'short'}).format(a)}`);}
  }else{
    for(let a=firstOfMonth(start);a<=end;a=new Date(a.getFullYear(),a.getMonth()+1,1,12)){const b=lastOfMonth(a);add(a,b,new Intl.DateTimeFormat('en-NG',{month:'short',year:'2-digit'}).format(a));}
  }
  return buckets;
}
function renderExpenseAnalysis(list,range){
  const expenses=expenseTransactions(list),total=spentTotal(expenses),groups={};
  expenses.forEach(t=>{const category=t.category||'Miscellaneous';(groups[category]??=[]).push(t);});
  const entries=Object.entries(groups).map(([name,items])=>({name,items,total:spentTotal(items)})).sort((a,b)=>b.total-a.total);
  const totalCount=expenses.length;
  $('#expenseAnalysisSummary').innerHTML=`<div><span>Total expenses</span><strong>${money(total,true)}</strong></div><div><span>Purchase records</span><strong>${totalCount}</strong></div><div><span>Categories used</span><strong>${entries.length}</strong></div>`;
  $('#expenseCategoryBreakdown').innerHTML=entries.map((entry,i)=>{
    const pct=total?entry.total/total*100:0;
    return `<div class="expense-category-row"><div class="expense-category-top"><div><strong>${escapeHtml(entry.name)}</strong><small>${entry.items.length} ${entry.items.length===1?'record':'records'}</small></div><div class="expense-category-value"><strong>${money(entry.total,true)}</strong><small>${pct.toFixed(1)}%</small></div></div><div class="expense-category-track"><span style="width:${pct}%;--category-index:${i}"></span></div></div>`;
  }).join('')||'<div class="legend-empty">No expenses recorded in this period.</div>';
  $('#expenseLedgerCount').textContent=`${totalCount} ${totalCount===1?'purchase':'purchases'}`;
  $('#expenseLedger').innerHTML=entries.map(entry=>{
    const itemGroups={};entry.items.forEach(t=>{const preferred=t.category==='Transport'||t.category==='Food'?t.subcategory:(t.description||t.subcategory);const key=String(preferred||t.description||'Unspecified purchase').trim()||'Unspecified purchase';(itemGroups[key]??=[]).push(t);});
    const itemRollup=Object.entries(itemGroups).map(([name,items])=>`<div class="expense-item-rollup"><span>${escapeHtml(name)}</span><strong>${money(spentTotal(items),true)}</strong><small>${items.length} ${items.length===1?'purchase':'purchases'}</small></div>`).join('');
    const rows=[...entry.items].sort((a,b)=>dateKey(b.date)-dateKey(a.date)).map(t=>`<div class="expense-ledger-row"><div><strong>${escapeHtml(titleFor(t))}</strong><small>${formatDate(t.date)}${t.isStockUp?' · Bulk / stock-up':''}${t.note?` · ${escapeHtml(t.note)}`:''}</small></div><strong>${money(t.amount,true)}</strong></div>`).join('');
    return `<details class="expense-ledger-group"><summary><span>${escapeHtml(entry.name)}</span><strong>${money(entry.total,true)}</strong><small>${entry.items.length} ${entry.items.length===1?'record':'records'}</small><span class="ledger-chevron">⌄</span></summary><div class="expense-ledger-items"><div class="expense-item-rollup-wrap"><div class="expense-item-rollup-heading">Purchase breakdown</div>${itemRollup}</div><div class="expense-ledger-detail-heading">Individual transactions</div>${rows}</div></details>`;
  }).join('')||'<div class="legend-empty">No purchase details for this period.</div>';
}
function renderIncomeAnalysis(list){
  const incomes=list.filter(t=>t.kind==='income'),total=incomeTotal(list),groups={};
  incomes.forEach(t=>{const key=t.source||'Other income';(groups[key]??=[]).push(t);});
  const entries=Object.entries(groups).map(([name,items])=>({name,items,total:incomeTotal(items)})).sort((a,b)=>b.total-a.total);
  $('#incomeAnalysisSummary').innerHTML=`<div><span>Total received</span><strong>${money(total,true)}</strong></div><div><span>Income entries</span><strong>${incomes.length}</strong></div><div><span>Income sources</span><strong>${entries.length}</strong></div>`;
  $('#incomeSourceBreakdown').innerHTML=entries.map((entry,i)=>{const pct=total?entry.total/total*100:0;return `<div class="expense-category-row"><div class="expense-category-top"><div><strong>${escapeHtml(entry.name)}</strong><small>${entry.items.length} ${entry.items.length===1?'entry':'entries'}</small></div><div class="expense-category-value"><strong>${money(entry.total,true)}</strong><small>${pct.toFixed(1)}%</small></div></div><div class="expense-category-track"><span style="width:${pct}%;--category-index:${i}"></span></div></div>`;}).join('')||'<div class="legend-empty">No income recorded in this period.</div>';
  $('#incomeLedgerCount').textContent=`${incomes.length} ${incomes.length===1?'entry':'entries'}`;
  $('#incomeLedger').innerHTML=entries.map(entry=>{const rows=[...entry.items].sort((a,b)=>dateKey(b.date)-dateKey(a.date)).map(t=>`<div class="expense-ledger-row"><div><strong>${escapeHtml(t.sourceDetail||t.source||'Income')}</strong><small>${formatDate(t.date)}${t.note?` · ${escapeHtml(t.note)}`:''}</small></div><strong>${money(t.amount,true)}</strong></div>`).join('');return `<details class="expense-ledger-group"><summary><span>${escapeHtml(entry.name)}</span><strong>${money(entry.total,true)}</strong><small>${entry.items.length} ${entry.items.length===1?'entry':'entries'}</small><span class="ledger-chevron">⌄</span></summary><div class="expense-ledger-items">${rows}</div></details>`;}).join('')||'<div class="legend-empty">No income details for this period.</div>';
}
function renderSavingsAnalysis(list){
  const moves=list.filter(t=>t.kind==='allocate'||t.kind==='withdraw'||t.kind==='goalPurchase');
  const allocated=moves.filter(t=>t.kind==='allocate').reduce((s,t)=>s+safeNumber(t.amount),0);
  const withdrawn=moves.filter(t=>t.kind==='withdraw').reduce((s,t)=>s+safeNumber(t.amount),0);
  const goalSpend=moves.filter(t=>t.kind==='goalPurchase').reduce((s,t)=>s+safeNumber(t.fundedPart),0);
  const balances=getBalances();
  $('#savingsAnalysisSummary').innerHTML=`<div><span>Allocated in period</span><strong>${money(allocated,true)}</strong></div><div><span>Moved back / used</span><strong>${money(withdrawn+goalSpend,true)}</strong></div><div><span>Currently held</span><strong>${money(balances.held,true)}</strong></div>`;
  const periodAllocations={};
  moves.filter(t=>t.kind==='allocate').forEach(t=>{const key=t.destinationName||'Savings';periodAllocations[key]=(periodAllocations[key]||0)+safeNumber(t.amount);});
  const currentDestinations=[...state.savingsBuckets.map(b=>({name:b.name,balance:safeNumber(b.balance)})),...state.goals.map(g=>({name:g.name,balance:safeNumber(g.funded)}))].sort((a,b)=>b.balance-a.balance);
  $('#savingsDestinationBreakdown').innerHTML=currentDestinations.map((dest,i)=>`<div class="expense-category-row"><div class="expense-category-top"><div><strong>${escapeHtml(dest.name)}</strong><small>${money(periodAllocations[dest.name]||0,true)} allocated in selected period</small></div><div class="expense-category-value"><strong>${money(dest.balance,true)}</strong><small>Current balance</small></div></div></div>`).join('')||'<div class="legend-empty">No savings buckets or projects set up yet.</div>';
  $('#savingsLedgerCount').textContent=`${moves.length} ${moves.length===1?'record':'records'}`;
  $('#savingsLedger').innerHTML=[...moves].sort((a,b)=>dateKey(b.date)-dateKey(a.date)).map(t=>{const label=t.kind==='allocate'?`Added to ${t.destinationName||'savings'}`:t.kind==='withdraw'?`Withdrawn from ${t.destinationName||'savings'}`:`Used for ${t.goalName||'project purchase'}`;const sign=t.kind==='allocate'?'+':'−';return `<div class="expense-ledger-row"><div><strong>${escapeHtml(label)}</strong><small>${formatDate(t.date)}${t.note?` · ${escapeHtml(t.note)}`:''}</small></div><strong>${sign}${money(t.kind==='goalPurchase'?safeNumber(t.fundedPart):t.amount,true)}</strong></div>`;}).join('')||'<div class="legend-empty">No savings activity for this period.</div>';
}
function setReportTab(tab){activeReportTab=tab;$$('[data-report-tab]').forEach(b=>b.classList.toggle('active',b.dataset.reportTab===tab));$$('[data-report-section]').forEach(s=>s.hidden=s.dataset.reportSection!==tab);}
function renderReports(){
  const range=reportRange();
  $('#reportCustomRange').hidden=range.period!=='custom';
  $('.report-page-heading').classList.toggle('is-custom-range',range.period==='custom');
  $('#reportRangeCaption').textContent=range.label;
  $('#reportRangeCaption').classList.toggle('range-invalid',!range.valid);
  const list=reportTransactions(),inc=incomeTotal(list),out=spentTotal(list),net=inc-out,bal=getBalances();
  $('#reportIncome').textContent=money(inc,true);$('#reportExpense').textContent=money(out,true);$('#reportNet').textContent=money(net,true);$('#reportNet').style.color=net<0?'var(--red)':'var(--green)';
  $('#reportAvailable').textContent=money(bal.available,true);$('#reportHeld').textContent=money(bal.held,true);$('#reportTransactions').textContent=String(list.length);
  const categoryGroups={};expenseTransactions(list).forEach(t=>{const key=t.category||'Miscellaneous';categoryGroups[key]=(categoryGroups[key]||0)+safeNumber(t.amount);});
  const entries=Object.entries(categoryGroups).sort((a,b)=>b[1]-a[1]);const max=Math.max(1,...entries.map(x=>x[1]));
  $('#categoryReport').innerHTML=entries.slice(0,5).map(([name,value])=>`<div class="category-line"><div class="category-line-top"><span>${escapeHtml(name)}</span><strong>${money(value,true)}</strong></div><div class="progress-track"><div class="progress-fill" style="--fill:${value/max}"></div></div></div>`).join('')||'<div class="legend-empty">No spending recorded for this period.</div>';
  renderExpenseAnalysis(list,range);renderIncomeAnalysis(list);renderSavingsAnalysis(list);setReportTab(activeReportTab);
  const buckets=buildReportBuckets(range);
  $('#chartPeriodLabel').textContent=range.period==='all'?'Recent active months':buckets.length&&buckets[0].start===buckets[0].end?'By day':range.period==='year'||buckets.length>8?'By month':'By period';
  const values=buckets.map(bucket=>{const tx=list.filter(t=>t.date>=bucket.start&&t.date<=bucket.end);return {inc:incomeTotal(tx),out:spentTotal(tx)};});
  const peak=Math.max(1,...values.flatMap(v=>[v.inc,v.out]));
  $('#cashflowChart').innerHTML=values.length?buckets.map((bucket,i)=>`<div class="chart-column"><div class="bar-pair"><div class="bar income" title="Income ${money(values[i].inc)}" style="height:${Math.max(values[i].inc?3:0,values[i].inc/peak*100)}%"></div><div class="bar expense" title="Expenses ${money(values[i].out)}" style="height:${Math.max(values[i].out?3:0,values[i].out/peak*100)}%"></div></div><small>${escapeHtml(bucket.label)}</small></div>`).join(''):'<div class="chart-empty">Your chart will build as you record activity.</div>';
}
function fillSettings(){
  $('#profileName').value=state.profile.name||'';$('#currencySelect').value=state.profile.currency||'NGN';$('#baseSalary').value=state.profile.baseSalary??275000;$('#overtimeRate').value=state.profile.overtimeRate??1200;$('#openingBalance').value=state.openingBalance||0;
  const custom=state.customCategories||[];$('#customCategoryList').innerHTML=custom.map((c,i)=>`<span class="custom-category-chip">${escapeHtml(c.name)} <button data-remove-category="${i}" aria-label="Remove ${escapeHtml(c.name)}">×</button></span>`).join('')||'<span class="legend-empty">No custom categories yet.</span>';
  $('#categoryLimitRows').innerHTML=allCategories().map(c=>`<label class="category-limit-row"><span>${escapeHtml(c.name)}</span><span class="limit-input-wrap"><input type="number" min="0" step="100" inputmode="decimal" name="limit_${escapeHtml(c.name)}" data-limit-category="${escapeHtml(c.name)}" value="${state.spendingLimits[c.name]||''}" placeholder="No limit"><small>₦ / month</small></span></label>`).join('');
  renderLimitStatus();
  $('#lastBackupLabel').textContent=state.lastBackupAt?`Last backup: ${formatDate(state.lastBackupAt.slice(0,10))}`:'No backup recorded yet';
}


function currentMonthLimitUsage(category){
  const prefix=localDate().slice(0,7);
  return spentTotal(state.transactions.filter(t=>(t.kind==='expense'||t.kind==='goalPurchase')&&String(t.date||'').startsWith(prefix)&&((t.category||'Miscellaneous')===category)));
}
function renderHomeLimitAlerts(){
  const host=$('#homeLimitAlerts');if(!host)return;
  const over=Object.entries(state.spendingLimits||{}).filter(([category,limit])=>safeNumber(limit)>0&&currentMonthLimitUsage(category)>safeNumber(limit));
  host.innerHTML=over.map(([category,limit])=>`<div class="home-limit-alert"><span class="limit-alert-pulse">!</span><span><strong>${escapeHtml(category)} limit exceeded</strong><small>${money(currentMonthLimitUsage(category))} spent · ${money(limit)} monthly limit</small></span><button type="button" data-view="settings">Review</button></div>`).join('');
}
function renderLimitStatus(){
  const categories=Object.keys(state.spendingLimits||{}).filter(k=>safeNumber(state.spendingLimits[k])>0);
  const rows=categories.map(category=>{const limit=safeNumber(state.spendingLimits[category]),spent=currentMonthLimitUsage(category),over=spent>limit;return `<div class="limit-status-row ${over?'is-over-limit':''}"><div><strong>${escapeHtml(category)}</strong><small>${money(spent)} spent of ${money(limit)}</small></div><span class="limit-status-pill">${over?'Limit exceeded':'Within limit'}</span><div class="limit-progress"><span style="width:${Math.min(100,limit?spent/limit*100:0)}%"></span></div></div>`;});
  const host=$('#limitStatusList');if(host)host.innerHTML=rows.join('')||'<p class="field-help">No monthly limits set yet. Add a limit above to start tracking one.</p>';
}
async function editGoal(id){
  const goal=state.goals.find(g=>g.id===id);if(!goal)return;
  const name=await appPrompt('Update the project name:',goal.name,'Edit project');if(name===null)return;if(!name.trim()){showToast('Project name cannot be empty.');return;}
  const raw=await appPrompt('Update the target amount:',String(goal.target),'Edit project target','number');if(raw===null)return;const target=safeNumber(raw);if(!(target>0)){showToast('Enter a valid target amount.');return;}
  const cadenceRaw=await appPrompt('Contribution plan: manual, daily, weekly or monthly.',goal.cadence||'manual','Contribution preference');if(cadenceRaw===null)return;const cadence=['manual','daily','weekly','monthly'].includes(cadenceRaw.trim().toLowerCase())?cadenceRaw.trim().toLowerCase():'manual';
  const minor=await appDialog({title:'Project priority',message:'Choose the project group. Confirm = Minor project; Cancel = Main project.',confirmText:'Minor project',cancelText:'Main project'});
  goal.name=name.trim().slice(0,45);goal.target=target;goal.cadence=cadence;goal.optional=minor===true;await persist();render();showToast('Project updated. Existing contributions and balances were preserved.');
}
async function deleteGoal(id){
  const goal=state.goals.find(g=>g.id===id);if(!goal)return;
  if(safeNumber(goal.funded)>0){await appAlert(`“${goal.name}” still has ${money(goal.funded)} allocated. Withdraw or reallocate those funds before deleting this project.`, 'Project has funds');return;}
  if(!await appConfirm(`Delete “${goal.name}”? Existing transaction history will remain in your activity ledger.`, 'Delete project'))return;
  state.goals=state.goals.filter(g=>g.id!==id);await persist();render();showToast('Project deleted.');
}
async function maybeShowBackupReminder(){
  const now=Date.now(),last=state.lastBackupAt?Date.parse(state.lastBackupAt):0,snooze=state.backupReminderSnoozedUntil?Date.parse(state.backupReminderSnoozedUntil):0;
  const hasRecords=state.transactions.length>0||state.goals.some(g=>g.funded>0)||state.savingsBuckets.some(b=>b.balance>0);
  const created=Date.parse(state.createdAt||new Date().toISOString());
  const due=last?now-last>=30*86400000:(hasRecords?true:now-created>=30*86400000);
  if(!due||snooze>now)return;
  const choice=await appDialog({title:'Time to back up your tracker',message:'Your finance records are stored on this device. Share a full backup to Google Drive when it is available in your Android share sheet, or download it and upload it manually. This protects you if the phone is lost or replaced.',confirmText:'Back up now',cancelText:'Remind me in 7 days'});
  if(choice===true)await exportJson();else{state.backupReminderSnoozedUntil=new Date(now+7*86400000).toISOString();await persist();}
}


function enhanceSelects(root=document){
  root.querySelectorAll('select:not([data-app-select-ready])').forEach(select=>{select.dataset.appSelectReady='1';select.classList.add('app-select-native');const wrap=document.createElement('div');wrap.className='app-select';wrap.dataset.forSelect=select.id||select.name||'';const trigger=document.createElement('button');trigger.type='button';trigger.className='app-select-trigger';trigger.textContent=select.selectedOptions[0]?.textContent||'Select';trigger.setAttribute('aria-haspopup','listbox');const list=document.createElement('div');list.className='app-select-options';list.setAttribute('role','listbox');const refresh=()=>{trigger.textContent=select.selectedOptions[0]?.textContent||'Select';trigger.disabled=select.disabled;list.innerHTML=[...select.options].filter(o=>!o.disabled).map((o,i)=>`<button type="button" class="app-select-option" role="option" aria-selected="${o.selected?'true':'false'}" data-value="${escapeHtml(o.value)}">${escapeHtml(o.textContent)}${o.selected?' ✓':''}</button>`).join('');};refresh();select.parentNode.insertBefore(wrap,select);wrap.append(trigger,list,select);trigger.addEventListener('click',()=>{document.querySelectorAll('.app-select.open').forEach(x=>{if(x!==wrap)x.classList.remove('open')});wrap.classList.toggle('open');});list.addEventListener('click',e=>{const option=e.target.closest('[data-value]');if(!option)return;select.value=option.dataset.value;select.dispatchEvent(new Event('change',{bubbles:true}));refresh();wrap.classList.remove('open');});select.addEventListener('change',refresh);new MutationObserver(refresh).observe(select,{childList:true,subtree:true,attributes:true,attributeFilter:['selected','disabled']});});
}
document.addEventListener('click',e=>{if(!e.target.closest('.app-select'))document.querySelectorAll('.app-select.open').forEach(x=>x.classList.remove('open'));if(!e.target.closest('.description-input-wrap'))hideDescriptionSuggestions();});

function hideDescriptionSuggestions(){const box=$('#descriptionSuggestions');if(box){box.hidden=true;box.innerHTML='';}}
function renderDescriptionSuggestions(category,query){const box=$('#descriptionSuggestions');if(!box)return;const matches=getDescriptionSuggestions(category,query);if(!matches.length){hideDescriptionSuggestions();return;}box.innerHTML=matches.map(x=>`<button type="button" class="description-suggestion" data-use-description="${escapeHtml(x.label)}"><span><strong>${escapeHtml(x.label)}</strong><small>Previously used in ${escapeHtml(category)}</small></span><i>Use</i></button>`).join('');box.hidden=false;}

function openEntry(mode='expense',preset={}){
  entryMode=mode;$('#modalBackdrop').classList.add('open');$('#modalBackdrop').setAttribute('aria-hidden','false');document.body.style.overflow='hidden';
  $$('.entry-tab').forEach(b=>b.classList.toggle('active',b.dataset.entry===mode));
  renderEntryFields(preset);$('#formError').textContent='';setTimeout(()=>$('#entryFields input, #entryFields select')?.focus(),80);
}
function closeEntry(){ $('#modalBackdrop').classList.remove('open');$('#modalBackdrop').setAttribute('aria-hidden','true');document.body.style.overflow=''; }
function field(label,html,extra=''){return `<div class="field ${extra}"><label>${label}</label>${html}</div>`;}
function selectOptions(items,selected){return items.map(v=>`<option value="${escapeHtml(v)}" ${v===selected?'selected':''}>${escapeHtml(v)}</option>`).join('');}
function renderEntryFields(preset={}){
  const balances=getBalances();let html='';
  if(entryMode==='expense'){
    html=`<div class="field-grid">${field('Amount',`<input name="amount" type="number" min="0.01" step="0.01" inputmode="decimal" placeholder="0.00" required value="${preset.amount||''}">`)}${field('Date',`<input name="date" type="date" value="${preset.date||localDate()}" required>`)}</div><div class="field-grid">${field('Category',`<select name="category" id="expenseCategory">${selectOptions(allCategories().map(c=>c.name),preset.category||'Transport')}</select>`)}${field('Transport purpose',`<select name="transportSubtype" id="transportSubtype"><option value="Transport to work">Transport to work</option><option value="Transport to market">Transport to market</option><option value="Other outings">Other outings</option><option value="Other transport">Other transport</option></select>`)}</div><div class="field" id="foodSubtypeField"><label>Food type</label><select name="subcategory" id="foodSubtype"><option value="Eat outside">Eat outside</option><option value="Cooked at home">Cooked at home</option><option value="Bought food / groceries">Bought food / groceries</option></select></div><div class="food-breakdown field-grid" id="foodBreakdown"><div class="field"><label>Eat outside</label><input name="foodOutside" id="foodOutside" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0"></div><div class="field"><label>Cooked at home</label><input name="foodHome" id="foodHome" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0"></div><div class="field full"><label>Bought food / groceries</label><input name="foodBought" id="foodBought" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0"></div><p class="field-help full" id="foodTotalLabel">Combined food total: ₦0</p></div><label class="check-field"><input name="isStockUp" type="checkbox"> Mark as bulk / monthly stock-up</label>${field('Description (optional)',`<div class="description-input-wrap"><input name="description" id="expenseDescription" maxlength="70" autocomplete="off" placeholder="e.g. detergent, fuel, tyre, bread"><div class="description-suggestions" id="descriptionSuggestions" hidden></div></div>`,'full')}${field('Note (optional)',`<input name="note" maxlength="120" placeholder="Add a short note">`,'full')}<p class="field-help">For detailed reports, add a clear item or purpose in the description (for example, fuel, detergent, tyre or transport to work). Record what you spent. No need to choose which account or pool the money came from.</p>`;
  }else if(entryMode==='income'){
    html=`<div class="field-grid">${field('Amount received',`<input name="amount" id="incomeAmount" type="number" min="0.01" step="0.01" inputmode="decimal" placeholder="e.g. 300000" required>`) }${field('Date received',`<input name="date" type="date" value="${localDate()}" required>`)}</div><div class="field-grid">${field('Income type',`<select name="source" id="incomeSource"><option>Salary</option><option>Overtime</option><option>Allowance</option><option>Professional fee</option><option>Tips / gifts</option><option>Prop-firm payout</option><option>Other income</option></select>`)}${field('Description (optional)',`<input name="sourceDetail" id="incomeSourceDetail" maxlength="70" placeholder="e.g. customer tip, consultation fee">`)}</div>${field('Note (optional)',`<input name="note" maxlength="120" placeholder="e.g. December salary">`,'full')}<p class="field-help">Record salary, tips, professional fees, allowances or any other money received. Income source is for reporting only; it does not restrict how you use the money.</p>`;
  }else{
    html=`<div class="field-grid">${field('Move money to',`<select name="destinationType" id="destinationType"><option value="bucket">Savings bucket</option><option value="goal">A goal / project</option></select>`)}${field('Date',`<input name="date" type="date" value="${localDate()}" required>`)}</div><div class="field-grid" id="destinationRow">${field('Choose destination',`<select name="destinationId" id="destinationId"></select>`)}${field('Amount',`<input name="amount" type="number" min="0.01" step="0.01" inputmode="decimal" placeholder="0.00" required>`)}</div><div class="field-help" id="destinationHelp">Available to move: ${money(balances.available)}. This is a transfer, not an expense.</div>${field('Note (optional)',`<input name="note" maxlength="120" placeholder="e.g. Monthly savings">`,'full')}`;
  }
  $('#entryFields').innerHTML=html;enhanceSelects($('#entryFields'));
  const title={expense:'Add expense',income:'Add income',allocate:'Move money to savings'};
  $('#modalTitle').textContent=title[entryMode];$('#modalEyebrow').textContent=entryMode==='allocate'?'SAVINGS TRANSFER':entryMode==='income'?'MONEY RECEIVED':'PURCHASE / SPENDING';$('#submitEntry').textContent=entryMode==='expense'?'Save expense':entryMode==='income'?'Save income':'Move money';
  if(entryMode==='expense'){
    const cat=$('#expenseCategory');const food=$('#foodSubtype');const transport=$('#transportSubtype');
    const sync=()=>{const isFood=cat.value==='Food',isTransport=cat.value==='Transport';$('#foodSubtypeField').style.display=isFood?'grid':'none';transport.closest('.field').style.display=isTransport?'grid':'none';$('#foodBreakdown').style.display=isFood?'grid':'none';const amountField=$('#entryFields input[name="amount"]');amountField.readOnly=isFood;amountField.placeholder=isFood?'Calculated from food entries':'0.00';if(isFood)updateFoodTotal();else amountField.value='';const desc=$('#entryFields input[name="description"]');desc.placeholder=isTransport?'e.g. commute, bus fare, ride to market':cat.value==='Household & groceries'?'e.g. detergent, fuel, tyre, foodstuff':'e.g. item or purchase details';renderDescriptionSuggestions(cat.value,desc.value);};
    const updateFoodTotal=()=>{const total=['foodOutside','foodHome','foodBought'].reduce((sum,id)=>sum+safeNumber($('#'+id).value),0);$('#entryFields input[name="amount"]').value=total?total.toFixed(2):'';$('#foodTotalLabel').textContent=`Combined food total: ${money(total)}`;};
    ['foodOutside','foodHome','foodBought'].forEach(id=>$('#'+id).addEventListener('input',updateFoodTotal));cat.addEventListener('change',sync);sync();
    const desc=$('#expenseDescription');desc.addEventListener('input',()=>renderDescriptionSuggestions(cat.value,desc.value));desc.addEventListener('focus',()=>renderDescriptionSuggestions(cat.value,desc.value));
  }
  if(entryMode==='allocate'){
    const type=$('#destinationType'),dest=$('#destinationId');
    const sync=()=>{const list=type.value==='bucket'?state.savingsBuckets:state.goals.filter(g=>!g.archived);dest.innerHTML=list.map(x=>`<option value="${escapeHtml(x.id)}">${escapeHtml(x.name)}</option>`).join('')||'<option value="">No destinations available</option>';$('#destinationHelp').textContent=`Available to move: ${money(getBalances().available)}. This is a transfer, not an expense.`;};
    type.addEventListener('change',sync);sync();
  }
}
function addTransaction(data){state.transactions.push({id:uid('tx'),createdAt:new Date().toISOString(),...data});}
async function submitEntry(event){
  event.preventDefault();const form=$('#entryForm');const fd=new FormData(form);const amount=safeNumber(fd.get('amount'));const date=fd.get('date')||localDate();const note=String(fd.get('note')||'').trim();const balances=getBalances();let error='';
  if(entryMode==='expense'){
    const category=String(fd.get('category')||'Miscellaneous');const foodParts=category==='Food'?[['Eat outside',safeNumber(fd.get('foodOutside'))],['Cooked at home',safeNumber(fd.get('foodHome'))],['Bought food / groceries',safeNumber(fd.get('foodBought'))]].filter(x=>x[1]>0):[[String(fd.get('subcategory')||''),amount]];const expenseTotal=category==='Food'?foodParts.reduce((sum,x)=>sum+x[1],0):amount;
    if(!(expenseTotal>0))error='Enter at least one amount greater than zero.';
    if(error){$('#formError').textContent=error;return;}
    const enteredDescription=String(fd.get('description')||'').trim();if(enteredDescription)rememberExpenseDescription(category,enteredDescription);
    for(const [subcategory,partAmount] of foodParts){const detail=category==='Food'?subcategory:category==='Transport'?String(fd.get('transportSubtype')||'Other transport'):'';const description=enteredDescription;const common={amount:partAmount,category,subcategory:detail,description,note,date,isStockUp:fd.get('isStockUp')==='on'};addTransaction({kind:'expense',...common});}
  }else if(entryMode==='income'){
    if(!(amount>0))error='Enter the amount received.';
    if(error){$('#formError').textContent=error;return;}
    const source=String(fd.get('source')||'Other income');const sourceDetail=String(fd.get('sourceDetail')||'').trim();addTransaction({kind:'income',amount,source,sourceDetail,note,date});
  }else{
    const type=fd.get('destinationType');const id=fd.get('destinationId');const obj=(type==='bucket'?state.savingsBuckets:state.goals).find(x=>x.id===id);
    if(!(amount>0))error='Enter an amount greater than zero.';
    else if(!obj)error='Choose a valid savings destination.';
    else if(amount>balances.available+0.0001)error='You cannot move more than your available balance.';
    if(error){$('#formError').textContent=error;return;}
    obj[type==='bucket'?'balance':'funded']+=amount;
    addTransaction({kind:'allocate',amount,destinationType:type,destinationId:id,destinationName:obj.name,note,date});
  }
  await persist();closeEntry();render();showToast(entryMode==='allocate'?'Money moved successfully.':'Transaction saved.');
}
async function deleteTransaction(id){
  const t=state.transactions.find(x=>x.id===id);if(!t)return;
  if(t.kind==='allocate'){
    const created=Date.parse(t.createdAt||0);
    const laterUse=state.transactions.some(x=>x.id!==id&&Date.parse(x.createdAt||0)>created&&(
      (t.destinationType==='bucket'&&x.kind==='withdraw'&&x.destinationId===t.destinationId)||
      (t.destinationType==='goal'&&((x.kind==='goalPurchase'&&x.goalId===t.destinationId)||(x.kind==='withdraw'&&x.destinationType==='goal'&&x.destinationId===t.destinationId)))
    ));
    if(laterUse){showToast('Delete the later withdrawal or goal purchase first; this transfer has already been used.');return;}
  }
  if(!await appConfirm('Delete this transaction? The related balances will be recalculated.','Delete transaction'))return;
  if(t.kind==='allocate'){
    const obj=t.destinationType==='bucket'?state.savingsBuckets.find(x=>x.id===t.destinationId):state.goals.find(x=>x.id===t.destinationId);
    if(obj){const key=t.destinationType==='bucket'?'balance':'funded';obj[key]=Math.max(0,obj[key]-t.amount);}
  }else if(t.kind==='withdraw'){
    if(t.destinationType==='goal'){const obj=state.goals.find(x=>x.id===t.destinationId);if(obj)obj.funded+=t.amount;}else{const obj=state.savingsBuckets.find(x=>x.id===t.destinationId);if(obj)obj.balance+=t.amount;}
  }else if(t.kind==='goalPurchase'){
    const obj=state.goals.find(x=>x.id===t.goalId);if(obj)obj.funded+=safeNumber(t.fundedPart);
  }
  state.transactions=state.transactions.filter(x=>x.id!==id);await persist();render();showToast('Transaction deleted.');
}
async function withdrawBucket(id){
  const bucket=state.savingsBuckets.find(x=>x.id===id);if(!bucket||bucket.balance<=0){showToast('There is no money in this bucket to withdraw.');return;}
  const raw=await appPrompt(`Amount to withdraw from ${bucket.name} (${money(bucket.balance)} available):`,String(bucket.balance),'Withdraw savings','number');if(raw===null)return;const amount=safeNumber(raw);
  if(!(amount>0)||amount>bucket.balance){showToast('Enter a valid amount within the bucket balance.');return;}
  bucket.balance-=amount;addTransaction({kind:'withdraw',amount,destinationType:'bucket',destinationId:id,destinationName:bucket.name,date:localDate(),note:'Transferred back to available balance'});await persist();render();showToast('Withdrawal recorded.');
}
async function withdrawGoal(id){
  const goal=state.goals.find(g=>g.id===id);if(!goal||safeNumber(goal.funded)<=0){showToast('There is no money in this project to withdraw.');return;}
  const raw=await appPrompt(`Amount to withdraw from ${goal.name} (${money(goal.funded)} available):`,String(goal.funded),'Withdraw project funds','number');if(raw===null)return;const amount=safeNumber(raw);
  if(!(amount>0)||amount>goal.funded){showToast('Enter a valid amount within the project balance.');return;}
  goal.funded-=amount;addTransaction({kind:'withdraw',amount,destinationType:'goal',destinationId:id,destinationName:goal.name,date:localDate(),note:'Withdrawn from project to available balance'});await persist();render();showToast('Project withdrawal recorded.');
}

async function addGoal(){
  const name=await appPrompt('What are you saving for?','','New project');if(!name?.trim())return;const raw=await appPrompt('Target amount (numbers only):','','Project target','number');if(raw===null)return;const target=safeNumber(raw);if(!(target>0)){showToast('Enter a valid target amount.');return;}
  const cadenceRaw=await appPrompt('Contribution plan: manual, daily, weekly or monthly. This is a reminder preference, not an automatic debit.','manual','Contribution preference');if(cadenceRaw===null)return;const cadence=['manual','daily','weekly','monthly'].includes(cadenceRaw.trim().toLowerCase())?cadenceRaw.trim().toLowerCase():'manual';
  const minor=await appDialog({title:'Project priority',message:'Choose how this project should be grouped.',confirmText:'Minor project',cancelText:'Main project'});
  state.goals.push({id:uid('goal'),name:name.trim().slice(0,45),target,funded:0,optional:minor===true,cadence,icon:'◎'});await persist();render();setView('goals');showToast('Project added.');
}
async function addBucket(){
  const name=await appPrompt('Name this savings bucket:','','New savings bucket');if(!name?.trim())return;if(state.savingsBuckets.some(b=>b.name.toLowerCase()===name.trim().toLowerCase())){showToast('A bucket with that name already exists.');return;}
  state.savingsBuckets.push({id:uid('bucket'),name:name.trim().slice(0,40),balance:0,icon:'◎'});await persist();render();showToast('Savings bucket added.');
}
async function addCustomCategory(){
  const raw=await appPrompt('Name this expense category:','','New expense category');if(!raw?.trim())return;const name=raw.trim().slice(0,35);
  if(allCategories().some(c=>c.name.toLowerCase()===name.toLowerCase())){showToast('That category already exists.');return;}
  state.customCategories.push({name,icon:'◇',color:'#9a9e91'});await persist();render();if(activeView==='settings')fillSettings();showToast('Custom category added.');
}
async function removeCustomCategory(index){
  const category=state.customCategories[index];if(!category)return;
  if(state.transactions.some(t=>t.category===category.name)){showToast('This category is used by existing transactions and cannot be removed.');return;}
  if(!await appConfirm(`Remove the “${category.name}” category?`,'Remove category'))return;state.customCategories.splice(index,1);await persist();render();fillSettings();showToast('Category removed.');
}
function exportFile(filename,content,type){const blob=new Blob([content],{type});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
async function exportJson(){state.lastBackupAt=new Date().toISOString();state.backupReminderSnoozedUntil=null;await persist();const payload={...state,backupFormat:'elfuego-wealth',backupSchemaVersion:2,exportedAt:new Date().toISOString(),app:'EL_FUEGO Wealth'};exportFile(`el-fuego-wealth-backup-${localDate()}.json`,JSON.stringify(payload,null,2),'application/json');if(activeView==='settings')fillSettings();showToast('Backup downloaded. Copy it somewhere safe outside this phone.');}
async function shareBackupToDrive(){const exportedAt=new Date().toISOString();const payload={...state,lastBackupAt:exportedAt,backupFormat:'elfuego-wealth',backupSchemaVersion:2,exportedAt,app:'EL_FUEGO Wealth'};const file=typeof File!=='undefined'?new File([JSON.stringify(payload,null,2)],`el-fuego-wealth-backup-${localDate()}.json`,{type:'application/json'}):null;try{if(file&&navigator.share&&navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:'EL_FUEGO Wealth backup',text:'Full personal finance backup. Save this file to Google Drive.'});state.lastBackupAt=exportedAt;state.backupReminderSnoozedUntil=null;await persist();if(activeView==='settings')fillSettings();showToast('Backup shared. Confirm it was saved in Google Drive.');return;}}catch(error){if(error&&error.name==='AbortError')return;}await exportJson();showToast('Sharing is unavailable here; backup downloaded. Upload the JSON file to Google Drive.');}
function csvCell(value){const s=String(value??'');return `"${s.replace(/"/g,'""')}"`;}
function exportCsv(){const headers=['Date','Type','Description','Category','Source','Amount','Funded from goal','Destination','Note'];const rows=[...state.transactions].sort((a,b)=>dateKey(a.date)-dateKey(b.date)).map(t=>[t.date,t.kind,titleFor(t),t.category||'',t.source||'',t.amount,t.fundedPart||'',t.destinationName||t.goalName||'',t.note||'']);const csv=[headers,...rows].map(row=>row.map(csvCell).join(',')).join('\r\n');exportFile(`el-fuego-wealth-transactions-${localDate()}.csv`,`\uFEFF${csv}`,'text/csv;charset=utf-8');showToast('CSV exported.');}
function exportExpenseReportCsv(){
  const range=reportRange();if(!range.valid){showToast('Choose a valid date range first.');return;}
  const expenses=expenseTransactions(reportTransactions());
  const headers=['Date','Category','Item / description','Purpose / food type','Amount','Bulk / stock-up','Note'];
  const rows=[...expenses].sort((a,b)=>dateKey(a.date)-dateKey(b.date)).map(t=>[t.date,t.category||'Miscellaneous',t.description||titleFor(t),t.subcategory||'',t.amount,t.isStockUp?'Yes':'No',t.note||'']);
  const csv=[headers,...rows].map(row=>row.map(csvCell).join(',')).join('\r\n');
  exportFile(`el-fuego-expense-report-${range.start}-to-${range.end}.csv`,`\uFEFF${csv}`,'text/csv;charset=utf-8');
  showToast('Detailed expense report downloaded.');
}
function exportIncomeReportCsv(){const range=reportRange();if(!range.valid)return;const rows=reportTransactions().filter(t=>t.kind==='income').map(t=>[t.date,t.source||'Other income',t.sourceDetail||'',t.amount,t.note||'']);const csv=[['Date','Income type','Description','Amount','Note'],...rows].map(r=>r.map(csvCell).join(',')).join('\r\n');exportFile(`el-fuego-income-report-${range.start}-to-${range.end}.csv`,`\uFEFF${csv}`,'text/csv;charset=utf-8');showToast('Income report downloaded.');}
function exportSavingsReportCsv(){const range=reportRange();if(!range.valid)return;const rows=reportTransactions().filter(t=>['allocate','withdraw','goalPurchase'].includes(t.kind)).map(t=>[t.date,t.kind,t.destinationName||t.goalName||'',t.amount,t.fundedPart||'',t.note||'']);const csv=[['Date','Activity','Destination','Amount','Funded amount','Note'],...rows].map(r=>r.map(csvCell).join(',')).join('\r\n');exportFile(`el-fuego-savings-report-${range.start}-to-${range.end}.csv`,`\uFEFF${csv}`,'text/csv;charset=utf-8');showToast('Savings report downloaded.');}
async function importJson(file){
  try{const parsed=JSON.parse(await file.text());if(!parsed||!Array.isArray(parsed.transactions)||!Array.isArray(parsed.goals)||!Array.isArray(parsed.savingsBuckets)||!parsed.profile||(parsed.backupFormat&&parsed.backupFormat!=='elfuego-wealth'))throw new Error('This file does not look like an EL_FUEGO Wealth backup.');
    if(!await appConfirm('Replace this device’s current workspace with the selected backup?','Restore backup'))return;
    state=normaliseState(parsed);await persist();render();showToast('Backup restored successfully.');
  }catch(error){await appAlert(error.message||'Could not read this backup file.','Backup error');}
  finally{$('#importJson').value='';}
}
async function resetData(){if(!await appConfirm('This will permanently delete all finance records on this device. Export a backup first if you need one. Continue?','Reset workspace'))return;if(!await appConfirm('Final confirmation: delete all transactions, savings and goals?','Final confirmation'))return;state=freshState();await persist();render();setView('home');showToast('Workspace reset.');}


// App-owned prompt, confirmation and alert surfaces.
let systemUiResolve=null;
function appDialog({title='Confirm',message='',fields=[],confirmText='Continue',cancelText='Cancel',showCancel=true}){
  return new Promise(resolve=>{systemUiResolve=resolve;const back=$('#systemUiBackdrop');$('#systemUiTitle').textContent=title;$('#systemUiMessage').textContent=message;$('#systemUiFields').innerHTML=fields.map((f,i)=>`<div class="system-ui-field"><label for="sysField${i}">${escapeHtml(f.label)}</label><input id="sysField${i}" type="${f.type||'text'}" value="${escapeHtml(f.value??'')}" placeholder="${escapeHtml(f.placeholder||'')}" ${f.inputmode?`inputmode="${f.inputmode}"`:''} ${f.required?'required':''}></div>`).join('');$('#systemUiAccept').textContent=confirmText;$('#systemUiCancel').textContent=cancelText;$('#systemUiCancel').style.display=showCancel?'':'none';back.classList.add('open');back.setAttribute('aria-hidden','false');document.body.style.overflow='hidden';setTimeout(()=>$('#systemUiFields input')?.focus(),60);});
}
function closeAppDialog(value){const back=$('#systemUiBackdrop');back.classList.remove('open');back.setAttribute('aria-hidden','true');document.body.style.overflow='';const resolve=systemUiResolve;systemUiResolve=null;if(resolve)resolve(value);}
function appConfirm(message,title='Please confirm'){return appDialog({title,message,confirmText:'Confirm'}).then(Boolean);}
function appPrompt(message,value='',title='Enter details',type='text'){return appDialog({title,message,fields:[{label:message,value,type,inputmode:type==='number'?'decimal':undefined}],confirmText:'Save'}).then(v=>v===false?null:v?.[0]??null);}
function appAlert(message,title='Notice'){return appDialog({title,message,showCancel:false,confirmText:'Okay'});}
function initSystemUi(){ $('#systemUiAccept').addEventListener('click',()=>{const values=$$('#systemUiFields input').map(x=>x.value);closeAppDialog(values.length?values:true);});$('#systemUiCancel').addEventListener('click',()=>closeAppDialog(false));$('#systemUiClose').addEventListener('click',()=>closeAppDialog(false));$('#systemUiBackdrop').addEventListener('click',e=>{if(e.target.id==='systemUiBackdrop')closeAppDialog(false);});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#systemUiBackdrop').classList.contains('open'))closeAppDialog(false);});}
initSystemUi();

// Navigation and delegated actions.
document.addEventListener('click',async event=>{
  const suggestionButton=event.target.closest('[data-use-description]');if(suggestionButton){const input=$('#expenseDescription');if(input){input.value=suggestionButton.dataset.useDescription;input.dispatchEvent(new Event('input',{bubbles:true}));}hideDescriptionSuggestions();return;}
  const viewButton=event.target.closest('[data-view]');if(viewButton){setView(viewButton.dataset.view);$('#profileMenu')?.classList.remove('open');$('#profileAvatar')?.setAttribute('aria-expanded','false');return;}
  const openButton=event.target.closest('[data-open]');if(openButton){openEntry(openButton.dataset.open,openButton.dataset.category?{category:openButton.dataset.category}:{});return;}
  const entryTab=event.target.closest('[data-entry]');if(entryTab){openEntry(entryTab.dataset.entry);return;}
  const deleteButton=event.target.closest('[data-delete]');if(deleteButton){await deleteTransaction(deleteButton.dataset.delete);return;}
  const editGoalButton=event.target.closest('[data-edit-goal]');if(editGoalButton){await editGoal(editGoalButton.dataset.editGoal);return;}
  const deleteGoalButton=event.target.closest('[data-delete-goal]');if(deleteGoalButton){await deleteGoal(deleteGoalButton.dataset.deleteGoal);return;}
  const fundButton=event.target.closest('[data-fund-goal]');if(fundButton){openEntry('allocate',{destinationType:'goal',destinationId:fundButton.dataset.fundGoal});$('#destinationType').value='goal';$('#destinationType').dispatchEvent(new Event('change'));$('#destinationId').value=fundButton.dataset.fundGoal;return;}
  const withdrawButton=event.target.closest('[data-withdraw]');if(withdrawButton){await withdrawBucket(withdrawButton.dataset.withdraw);return;}
  const withdrawGoalButton=event.target.closest('[data-withdraw-goal]');if(withdrawGoalButton){await withdrawGoal(withdrawGoalButton.dataset.withdrawGoal);return;}
  const removeCategory=event.target.closest('[data-remove-category]');if(removeCategory){await removeCustomCategory(Number(removeCategory.dataset.removeCategory));return;}
});
$('#mobileAdd').addEventListener('click',()=>openEntry('expense'));
$('#profileAvatar').addEventListener('click',()=>{const menu=$('#profileMenu');menu.classList.toggle('open');$('#profileAvatar').setAttribute('aria-expanded',menu.classList.contains('open')?'true':'false');});
$('#menuTheme').addEventListener('click',()=>{applyTheme(document.documentElement.dataset.theme==='dark'?'light':'dark');$('#profileMenu').classList.remove('open');});
document.addEventListener('click',e=>{if(!e.target.closest('.profile-menu-wrap')){$('#profileMenu')?.classList.remove('open');$('#profileAvatar')?.setAttribute('aria-expanded','false');}});
$('#closeModal').addEventListener('click',closeEntry);
$('#modalBackdrop').addEventListener('click',event=>{if(event.target===$('#modalBackdrop'))closeEntry();});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&$('#modalBackdrop').classList.contains('open'))closeEntry();});
$('#entryForm').addEventListener('submit',submitEntry);
$('#activitySearch').addEventListener('input',renderActivity);
$('#activityFilters').addEventListener('click',event=>{const button=event.target.closest('[data-filter]');if(!button)return;currentFilter=button.dataset.filter;$$('.filter-pill').forEach(b=>b.classList.toggle('active',b===button));renderActivity();});
$('#reportPeriod').addEventListener('change',renderReports);$('#reportStartDate').addEventListener('change',renderReports);$('#reportEndDate').addEventListener('change',renderReports);$('#exportExpenseReport').addEventListener('click',exportExpenseReportCsv);$('#exportIncomeReport').addEventListener('click',exportIncomeReportCsv);$('#exportSavingsReport').addEventListener('click',exportSavingsReportCsv);$$('[data-report-tab]').forEach(button=>button.addEventListener('click',()=>setReportTab(button.dataset.reportTab)));
$('#addGoalButton').addEventListener('click',addGoal);$('#addBucketButton').addEventListener('click',addBucket);$('#addCategoryButton').addEventListener('click',addCustomCategory);
$('#profileForm').addEventListener('submit',async event=>{event.preventDefault();state.profile.name=$('#profileName').value.trim();state.profile.currency=$('#currencySelect').value;state.profile.baseSalary=Math.max(0,safeNumber($('#baseSalary').value));state.profile.overtimeRate=Math.max(0,safeNumber($('#overtimeRate').value));state.openingBalance=Math.max(0,safeNumber($('#openingBalance').value));await persist();render();showToast('Preferences saved.');});
$('#limitsForm').addEventListener('submit',async event=>{event.preventDefault();const next={};$$('[data-limit-category]').forEach(input=>{const value=safeNumber(input.value);if(value>0)next[input.dataset.limitCategory]=value;});state.spendingLimits=next;await persist();fillSettings();renderHome();showToast('Monthly spending limits saved.');});
$('#exportJson').addEventListener('click',exportJson);$('#shareBackup')?.addEventListener('click',shareBackupToDrive);$('#exportCsv').addEventListener('click',exportCsv);$('#importJson').addEventListener('change',event=>{const file=event.target.files?.[0];if(file)importJson(file);});$('#resetData').addEventListener('click',resetData);

function applyTheme(theme){
  const next=theme==='light'?'light':'dark';
  document.documentElement.dataset.theme=next;
  try{localStorage.setItem('elfuego_wealth_theme',next);}catch(_){}
  const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.content=next==='dark'?'#101713':'#f4f5f0';
  const button=$('#themeToggle');if(button)button.setAttribute('aria-label',`Switch to ${next==='dark'?'light':'dark'} mode`);
}
function initTheme(){
  let saved='dark';try{saved=localStorage.getItem('elfuego_wealth_theme')||'dark';}catch(_){}
  applyTheme(saved);
  $('#themeToggle')?.addEventListener('click',()=>applyTheme(document.documentElement.dataset.theme==='dark'?'light':'dark'));
}
initTheme();

(async()=>{
  state=await loadState();
  // Apply sensible defaults to older or partially configured backups.
  if(!Array.isArray(state.goals))state.goals=structuredClone(DEFAULT_GOALS);
  if(!Array.isArray(state.savingsBuckets))state.savingsBuckets=structuredClone(DEFAULT_BUCKETS);
  render();enhanceSelects(document);
  setTimeout(()=>maybeShowBackupReminder().catch(()=>{}),900);
  if('serviceWorker' in navigator && location.protocol!=='file:')navigator.serviceWorker.register('./sw.js').catch(()=>{});
})();
