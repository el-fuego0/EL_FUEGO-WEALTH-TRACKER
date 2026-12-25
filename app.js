'use strict';

const DEFAULT_GOALS = [
  { id:'relocation', name:'Relocation', target:400000, funded:0, optional:false, icon:'⌂' },
  { id:'laptop', name:'Laptop', target:150000, funded:0, optional:false, icon:'▣' },
  { id:'solar', name:'Solar setup', target:450000, funded:0, optional:true, icon:'☼' },
  { id:'household', name:'Household & personal', target:100000, funded:0, optional:false, icon:'◇' }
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
  {name:'Health',icon:'✚',color:'#cb817a'},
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
let toastTimer = null;

const $ = (selector, root=document) => root.querySelector(selector);
const $$ = (selector, root=document) => [...root.querySelectorAll(selector)];
const localDate = () => { const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const safeNumber = value => Number.isFinite(Number(value)) ? Number(value) : 0;
const uid = prefix => `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,7)}`;

function freshState(){
  return {
    version:1,
    profile:{name:'',currency:'NGN',baseSalary:275000,overtimeRate:1200},
    openingBalance:0,
    transactions:[],
    customCategories:[],
    savingsBuckets:structuredClone(DEFAULT_BUCKETS),
    goals:structuredClone(DEFAULT_GOALS),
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
  s.transactions=Array.isArray(value.transactions)?value.transactions.filter(t=>t&&typeof t==='object'&&Number(t.amount)>=0):[];
  s.customCategories=Array.isArray(value.customCategories)?value.customCategories.filter(c=>c&&typeof c.name==='string').map(c=>({name:c.name.slice(0,35),icon:'◇',color:'#9a9e91'})):[];
  s.goals=Array.isArray(value.goals)?value.goals.map(g=>({...g,funded:Math.max(0,safeNumber(g.funded)),target:Math.max(0,safeNumber(g.target))})):base.goals;
  s.savingsBuckets=Array.isArray(value.savingsBuckets)?value.savingsBuckets.map(b=>({...b,balance:Math.max(0,safeNumber(b.balance))})):base.savingsBuckets;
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
  if(t.kind==='income')return t.source||'Income';
  if(t.kind==='allocate')return `Saved to ${t.destinationName||'savings'}`;
  if(t.kind==='withdraw')return `Withdrawal from ${t.destinationName||'savings'}`;
  if(t.kind==='goalPurchase')return `${t.goalName||'Goal'} purchase`;
  if(t.category==='Food'&&t.subcategory)return t.subcategory;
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
  $('#profileAvatar').textContent=(state.profile.name||'E').trim().charAt(0).toUpperCase();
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
  $('#goalPlanCaption').innerHTML=`Core goals <strong>${money(coreTarget,true)}</strong> · Including optional projects <strong>${money(target,true)}</strong>`;
  $('#goalTotalFunded').textContent=money(total,true);$('#bucketTotal').textContent=money(bucketTotal,true);$('#goalProgressOverall').textContent=`${target?Math.round(total/target*100):0}%`;$('#goalProgressCaption').textContent=`${active.length} active ${active.length===1?'goal':'goals'}`;
  $('#goalCards').innerHTML=active.map(g=>{const pct=g.target?Math.min(100,g.funded/g.target*100):0;return `<article class="goal-card"><div class="goal-card-header"><span class="goal-card-icon">${svgIcon(goalIconKey(g.name))}</span>${g.optional?'<span class="optional-tag">Optional project</span>':''}</div><h3>${escapeHtml(g.name)}</h3><span class="goal-target">Target · ${money(g.target)}</span><div class="goal-numbers"><strong>${money(g.funded,true)}</strong><span>${Math.round(pct)}% funded</span></div><div class="progress-track"><div class="progress-fill" style="--fill:${pct/100}"></div></div><div class="goal-card-footer"><span>${money(Math.max(0,g.target-g.funded),true)} remaining</span><button data-fund-goal="${escapeHtml(g.id)}">＋ Add funds</button></div></article>`;}).join('')||'<div class="legend-empty">No active goals. Add one when you are ready.</div>';
  $('#savingsBuckets').innerHTML=state.savingsBuckets.map(b=>`<div class="bucket-row"><span class="bucket-icon">${svgIcon('wallet')}</span><div class="bucket-copy"><strong>${escapeHtml(b.name)}</strong><small>Savings balance</small></div><strong>${money(b.balance)}</strong><button data-withdraw="${escapeHtml(b.id)}">Withdraw</button></div>`).join('')||'<div class="legend-empty">No savings buckets yet.</div>';
}
function reportTransactions(){const period=$('#reportPeriod')?.value||'month';return state.transactions.filter(t=>period==='all'?true:period==='year'?t.date?.startsWith(String(new Date().getFullYear())):isThisMonth(t.date));}
function renderReports(){
  const list=reportTransactions(),inc=incomeTotal(list),out=spentTotal(list),net=inc-out,bal=getBalances();
  $('#reportIncome').textContent=money(inc,true);$('#reportExpense').textContent=money(out,true);$('#reportNet').textContent=money(net,true);$('#reportNet').style.color=net<0?'var(--red)':'var(--green)';
  $('#reportAvailable').textContent=money(bal.available,true);$('#reportHeld').textContent=money(bal.held,true);$('#reportTransactions').textContent=String(list.length);
  const groups={};list.forEach(t=>{if(t.kind==='expense'||t.kind==='goalPurchase'){const k=t.category==='Food'&&t.subcategory?t.subcategory:(t.category||'Miscellaneous');groups[k]=(groups[k]||0)+t.amount;}});
  const entries=Object.entries(groups).sort((a,b)=>b[1]-a[1]);const max=Math.max(1,...entries.map(x=>x[1]));
  $('#categoryReport').innerHTML=entries.map(([name,value])=>`<div class="category-line"><div class="category-line-top"><span>${escapeHtml(name)}</span><strong>${money(value,true)}</strong></div><div class="progress-track"><div class="progress-fill" style="--fill:${value/max}"></div></div></div>`).join('')||'<div class="legend-empty">No spending recorded for this period.</div>';
  const now=new Date(),period=$('#reportPeriod').value;let buckets=[];
  if(period==='year'){
    buckets=Array.from({length:12},(_,i)=>{const d=new Date(now.getFullYear(),i,1);return {label:new Intl.DateTimeFormat('en',{month:'short'}).format(d),key:`${now.getFullYear()}-${String(i+1).padStart(2,'0')}`};});
    $('#chartPeriodLabel').textContent='By month';
  }else if(period==='all'){
    const keys=[...new Set(state.transactions.map(t=>t.date?.slice(0,7)).filter(Boolean))].sort().slice(-6);
    buckets=keys.map(key=>({key,label:new Intl.DateTimeFormat('en',{month:'short',year:'2-digit'}).format(new Date(`${key}-01T12:00:00`))}));
    $('#chartPeriodLabel').textContent='Last active months';
  }else{
    const daysInMonth=new Date(now.getFullYear(),now.getMonth()+1,0).getDate();
    const weekCount=Math.ceil(daysInMonth/7);
    buckets=Array.from({length:weekCount},(_,i)=>({label:`W${i+1}`,key:`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`,dayStart:i*7+1,dayEnd:Math.min(daysInMonth,(i+1)*7)}));
    $('#chartPeriodLabel').textContent='By week';
  }
  const values=buckets.map(b=>{const tx=list.filter(t=>period==='month'?t.date?.startsWith(b.key)&&Number(t.date.slice(8,10))>=b.dayStart&&Number(t.date.slice(8,10))<=b.dayEnd:t.date?.startsWith(b.key));return {inc:incomeTotal(tx),out:spentTotal(tx)};});
  const peak=Math.max(1,...values.flatMap(v=>[v.inc,v.out]));
  $('#cashflowChart').innerHTML=values.length?buckets.map((b,i)=>`<div class="chart-column"><div class="bar-pair"><div class="bar income" title="Income ${money(values[i].inc)}" style="height:${Math.max(values[i].inc?3:0,values[i].inc/peak*100)}%"></div><div class="bar expense" title="Expenses ${money(values[i].out)}" style="height:${Math.max(values[i].out?3:0,values[i].out/peak*100)}%"></div></div><small>${escapeHtml(b.label)}</small></div>`).join(''):'<div class="chart-empty">Your chart will build as you record activity.</div>';
}
function fillSettings(){
  $('#profileName').value=state.profile.name||'';$('#currencySelect').value=state.profile.currency||'NGN';$('#baseSalary').value=state.profile.baseSalary??275000;$('#overtimeRate').value=state.profile.overtimeRate??1200;$('#openingBalance').value=state.openingBalance||0;
  const custom=state.customCategories||[];$('#customCategoryList').innerHTML=custom.map((c,i)=>`<span class="custom-category-chip">${escapeHtml(c.name)} <button data-remove-category="${i}" aria-label="Remove ${escapeHtml(c.name)}">×</button></span>`).join('')||'<span class="legend-empty">No custom categories yet.</span>';
}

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
    html=`<div class="field-grid">${field('Amount',`<input name="amount" type="number" min="0.01" step="0.01" inputmode="decimal" placeholder="0.00" required value="${preset.amount||''}">`)}${field('Date',`<input name="date" type="date" value="${preset.date||localDate()}" required>`)}</div><div class="field-grid">${field('Category',`<select name="category" id="expenseCategory">${selectOptions(allCategories().map(c=>c.name),preset.category||'Transport')}</select>`)}${field('Food type',`<select name="subcategory" id="foodSubtype"><option value="Eat outside">Eat outside</option><option value="Cooked at home">Cooked at home</option></select>`)}</div><div class="field-grid">${field('Paid from',`<select name="source"><option value="available">Available balance (${money(balances.available,true)})</option><option value="goal">A funded goal</option></select>`)}${field('Goal to use',`<select name="goalId" id="expenseGoal">${selectOptions(state.goals.filter(g=>g.funded>0).map(g=>g.id),state.goals.find(g=>g.funded>0)?.id||'')}</select>`)}</div><label class="check-field"><input name="isStockUp" type="checkbox"> Mark as household / stock-up purchase</label>${field('Description (optional)',`<input name="description" maxlength="70" placeholder="What did you buy?">`,'full')}${field('Note (optional)',`<input name="note" maxlength="120" placeholder="Add a short note">`,'full')}<p class="field-help">Choose a funded goal when the purchase is being paid from money already set aside. Otherwise it comes from your available balance.</p>`;
  }else if(entryMode==='income'){
    html=`<div class="field-grid">${field('Income source',`<select name="source" id="incomeSource">${selectOptions(INCOME_SOURCES,'Salary')}</select>`)}${field('Date received',`<input name="date" type="date" value="${localDate()}" required>`)}</div><div class="field-grid" id="incomeAmountRow">${field('Amount received',`<input name="amount" id="incomeAmount" type="number" min="0.01" step="0.01" inputmode="decimal" value="${state.profile.baseSalary||275000}" required>`) }${field('Overtime hours',`<input name="hours" id="overtimeHours" type="number" min="0" step="0.5" inputmode="decimal" placeholder="e.g. 4">`)}</div><div class="field-grid" id="overtimeCalcRow">${field('Calculated overtime',`<output class="computed-value" id="overtimeCalculated">${money(0)}</output>`)}${field('Rate per hour',`<output class="computed-value" id="overtimeRateOutput">${money(state.profile.overtimeRate)}</output>`)}</div>${field('Note (optional)',`<input name="note" maxlength="120" placeholder="Add a short note">`,'full')}<p class="field-help" id="incomeHelp">Record salary when it is actually received. Prop-firm payouts should only be entered after they reach you.</p>`;
  }else{
    html=`<div class="field-grid">${field('Move money to',`<select name="destinationType" id="destinationType"><option value="bucket">Savings bucket</option><option value="goal">A goal / project</option></select>`)}${field('Date',`<input name="date" type="date" value="${localDate()}" required>`)}</div><div class="field-grid" id="destinationRow">${field('Choose destination',`<select name="destinationId" id="destinationId"></select>`)}${field('Amount',`<input name="amount" type="number" min="0.01" step="0.01" inputmode="decimal" placeholder="0.00" required>`)}</div><div class="field-help" id="destinationHelp">Available to move: ${money(balances.available)}. This is a transfer, not an expense.</div>${field('Note (optional)',`<input name="note" maxlength="120" placeholder="e.g. Monthly savings">`,'full')}`;
  }
  $('#entryFields').innerHTML=html;
  const title={expense:'Add expense',income:'Add income',allocate:'Move money to savings'};
  $('#modalTitle').textContent=title[entryMode];$('#modalEyebrow').textContent=entryMode==='allocate'?'SAVINGS TRANSFER':entryMode==='income'?'MONEY RECEIVED':'PURCHASE / SPENDING';$('#submitEntry').textContent=entryMode==='expense'?'Save expense':entryMode==='income'?'Save income':'Move money';
  if(entryMode==='expense'){
    const cat=$('#expenseCategory');const food=$('#foodSubtype');const source=$('#entryFields select[name="source"]');const goal=$('#expenseGoal');
    const sync=()=>{const isFood=cat.value==='Food';food.closest('.field').style.opacity=isFood?'1':'.45';food.disabled=!isFood;source.value='available';goal.disabled=source.value!=='goal';};
    cat.addEventListener('change',sync);source.addEventListener('change',()=>{goal.disabled=source.value!=='goal';});sync();
  }
  if(entryMode==='income'){
    const source=$('#incomeSource'),amount=$('#incomeAmount'),hours=$('#overtimeHours');
    const calc=()=>$('#overtimeCalculated').textContent=money(safeNumber(hours.value)*safeNumber(state.profile.overtimeRate));
    const sync=()=>{const isOT=source.value==='Overtime';hours.closest('.field').style.opacity=isOT?'1':'.45';hours.disabled=!isOT;$('#overtimeCalcRow').style.display=isOT?'grid':'none';amount.readOnly=isOT;if(source.value==='Salary'&&!amount.dataset.touched)amount.value=state.profile.baseSalary; if(isOT)amount.value=(safeNumber(hours.value)*safeNumber(state.profile.overtimeRate)).toFixed(2);else if(source.value!=='Salary')amount.value='';$('#incomeHelp').textContent=source.value==='Prop-firm payout'?'Only record a payout after the money has actually reached you.':source.value==='Salary'?'Base salary is prefilled for convenience. Confirm the amount received before saving.':isOT?`Overtime is calculated at ${money(state.profile.overtimeRate)} per hour.`:'Record income only when received.';calc();};
    amount.addEventListener('input',()=>amount.dataset.touched='1');hours.addEventListener('input',()=>{amount.value=(safeNumber(hours.value)*safeNumber(state.profile.overtimeRate)).toFixed(2);calc();});source.addEventListener('change',()=>{amount.dataset.touched='';sync();});sync();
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
    const category=String(fd.get('category')||'Miscellaneous');const from=fd.get('source')||'available';const goal=state.goals.find(g=>g.id===fd.get('goalId'));
    if(!(amount>0))error='Enter an amount greater than zero.';
    else if(from==='goal'&&!goal)error='Choose a funded goal for this purchase.';
    else if(from==='goal'&&goal&&amount>goal.funded+balances.available+0.0001)error='The goal funds plus your available balance are not enough for this purchase.';
    else if(from==='available'&&amount>balances.available+0.0001)error='This amount is higher than your available balance. Record a goal-funded purchase or check your balance.';
    if(error){$('#formError').textContent=error;return;}
    if(from==='goal'){
      const fundedPart=Math.min(amount,goal.funded);goal.funded-=fundedPart;
      addTransaction({kind:'goalPurchase',amount,fundedPart,goalId:goal.id,goalName:goal.name,category,subcategory:category==='Food'?fd.get('subcategory'):'',description:String(fd.get('description')||'').trim(),note,date,isStockUp:fd.get('isStockUp')==='on'});
    }else addTransaction({kind:'expense',amount,category,subcategory:category==='Food'?fd.get('subcategory'):'',description:String(fd.get('description')||'').trim(),note,date,isStockUp:fd.get('isStockUp')==='on'});
  }else if(entryMode==='income'){
    const source=String(fd.get('source')||'Other income');const incomeAmount=source==='Overtime'?safeNumber(fd.get('hours'))*safeNumber(state.profile.overtimeRate):amount;
    if(!(incomeAmount>0))error=source==='Overtime'?'Enter the overtime hours worked.':'Enter the amount received.';
    if(error){$('#formError').textContent=error;return;}
    addTransaction({kind:'income',amount:incomeAmount,source,note,date,hours:source==='Overtime'?safeNumber(fd.get('hours')):undefined,rate:source==='Overtime'?state.profile.overtimeRate:undefined});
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
      (t.destinationType==='goal'&&x.kind==='goalPurchase'&&x.goalId===t.destinationId)
    ));
    if(laterUse){showToast('Delete the later withdrawal or goal purchase first; this transfer has already been used.');return;}
  }
  if(!confirm('Delete this transaction? The related balances will be recalculated.'))return;
  if(t.kind==='allocate'){
    const obj=t.destinationType==='bucket'?state.savingsBuckets.find(x=>x.id===t.destinationId):state.goals.find(x=>x.id===t.destinationId);
    if(obj){const key=t.destinationType==='bucket'?'balance':'funded';obj[key]=Math.max(0,obj[key]-t.amount);}
  }else if(t.kind==='withdraw'){
    const obj=state.savingsBuckets.find(x=>x.id===t.destinationId);if(obj)obj.balance+=t.amount;
  }else if(t.kind==='goalPurchase'){
    const obj=state.goals.find(x=>x.id===t.goalId);if(obj)obj.funded+=safeNumber(t.fundedPart);
  }
  state.transactions=state.transactions.filter(x=>x.id!==id);await persist();render();showToast('Transaction deleted.');
}
async function withdrawBucket(id){
  const bucket=state.savingsBuckets.find(x=>x.id===id);if(!bucket||bucket.balance<=0){showToast('There is no money in this bucket to withdraw.');return;}
  const raw=prompt(`Amount to withdraw from ${bucket.name} (${money(bucket.balance)} available):`,String(bucket.balance));if(raw===null)return;const amount=safeNumber(raw);
  if(!(amount>0)||amount>bucket.balance){showToast('Enter a valid amount within the bucket balance.');return;}
  bucket.balance-=amount;addTransaction({kind:'withdraw',amount,destinationId:id,destinationName:bucket.name,date:localDate(),note:'Transferred back to available balance'});await persist();render();showToast('Withdrawal recorded.');
}
async function addGoal(){
  const name=prompt('What are you saving for?');if(!name?.trim())return;const raw=prompt('Target amount (numbers only):');if(raw===null)return;const target=safeNumber(raw);if(!(target>0)){showToast('Enter a valid target amount.');return;}
  state.goals.push({id:uid('goal'),name:name.trim().slice(0,45),target,funded:0,optional:false,icon:'◎'});await persist();render();setView('goals');showToast('Goal added.');
}
async function addBucket(){
  const name=prompt('Name this savings bucket:');if(!name?.trim())return;if(state.savingsBuckets.some(b=>b.name.toLowerCase()===name.trim().toLowerCase())){showToast('A bucket with that name already exists.');return;}
  state.savingsBuckets.push({id:uid('bucket'),name:name.trim().slice(0,40),balance:0,icon:'◎'});await persist();render();showToast('Savings bucket added.');
}
async function addCustomCategory(){
  const raw=prompt('Name this expense category:');if(!raw?.trim())return;const name=raw.trim().slice(0,35);
  if(allCategories().some(c=>c.name.toLowerCase()===name.toLowerCase())){showToast('That category already exists.');return;}
  state.customCategories.push({name,icon:'◇',color:'#9a9e91'});await persist();render();if(activeView==='settings')fillSettings();showToast('Custom category added.');
}
async function removeCustomCategory(index){
  const category=state.customCategories[index];if(!category)return;
  if(state.transactions.some(t=>t.category===category.name)){showToast('This category is used by existing transactions and cannot be removed.');return;}
  if(!confirm(`Remove the “${category.name}” category?`))return;state.customCategories.splice(index,1);await persist();render();fillSettings();showToast('Category removed.');
}
function exportFile(filename,content,type){const blob=new Blob([content],{type});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function exportJson(){const payload={...state,exportedAt:new Date().toISOString(),app:'EL_FUEGO Wealth'};exportFile(`el-fuego-wealth-backup-${localDate()}.json`,JSON.stringify(payload,null,2),'application/json');showToast('Backup downloaded.');}
function csvCell(value){const s=String(value??'');return `"${s.replace(/"/g,'""')}"`;}
function exportCsv(){const headers=['Date','Type','Description','Category','Source','Amount','Funded from goal','Destination','Note'];const rows=[...state.transactions].sort((a,b)=>dateKey(a.date)-dateKey(b.date)).map(t=>[t.date,t.kind,titleFor(t),t.category||'',t.source||'',t.amount,t.fundedPart||'',t.destinationName||t.goalName||'',t.note||'']);const csv=[headers,...rows].map(row=>row.map(csvCell).join(',')).join('\r\n');exportFile(`el-fuego-wealth-transactions-${localDate()}.csv`,`\uFEFF${csv}`,'text/csv;charset=utf-8');showToast('CSV exported.');}
async function importJson(file){
  try{const parsed=JSON.parse(await file.text());if(!parsed||!Array.isArray(parsed.transactions)||!Array.isArray(parsed.goals)||!Array.isArray(parsed.savingsBuckets)||!parsed.profile)throw new Error('This file does not look like an EL_FUEGO Wealth backup.');
    if(!confirm('Replace this device’s current workspace with the selected backup?'))return;
    state=normaliseState(parsed);await persist();render();showToast('Backup restored successfully.');
  }catch(error){alert(error.message||'Could not read this backup file.');}
  finally{$('#importJson').value='';}
}
async function resetData(){if(!confirm('This will permanently delete all finance records on this device. Export a backup first if you need one. Continue?'))return;if(!confirm('Final confirmation: delete all transactions, savings and goals?'))return;state=freshState();await persist();render();setView('home');showToast('Workspace reset.');}

// Navigation and delegated actions.
document.addEventListener('click',async event=>{
  const viewButton=event.target.closest('[data-view]');if(viewButton){setView(viewButton.dataset.view);return;}
  const openButton=event.target.closest('[data-open]');if(openButton){openEntry(openButton.dataset.open,openButton.dataset.category?{category:openButton.dataset.category}:{});return;}
  const entryTab=event.target.closest('[data-entry]');if(entryTab){openEntry(entryTab.dataset.entry);return;}
  const deleteButton=event.target.closest('[data-delete]');if(deleteButton){await deleteTransaction(deleteButton.dataset.delete);return;}
  const fundButton=event.target.closest('[data-fund-goal]');if(fundButton){openEntry('allocate',{destinationType:'goal',destinationId:fundButton.dataset.fundGoal});$('#destinationType').value='goal';$('#destinationType').dispatchEvent(new Event('change'));$('#destinationId').value=fundButton.dataset.fundGoal;return;}
  const withdrawButton=event.target.closest('[data-withdraw]');if(withdrawButton){await withdrawBucket(withdrawButton.dataset.withdraw);return;}
  const removeCategory=event.target.closest('[data-remove-category]');if(removeCategory){await removeCustomCategory(Number(removeCategory.dataset.removeCategory));return;}
});
$('#mobileAdd').addEventListener('click',()=>openEntry('expense'));
$('#profileAvatar').addEventListener('click',()=>setView('settings'));
$('#closeModal').addEventListener('click',closeEntry);
$('#modalBackdrop').addEventListener('click',event=>{if(event.target===$('#modalBackdrop'))closeEntry();});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&$('#modalBackdrop').classList.contains('open'))closeEntry();});
$('#entryForm').addEventListener('submit',submitEntry);
$('#activitySearch').addEventListener('input',renderActivity);
$('#activityFilters').addEventListener('click',event=>{const button=event.target.closest('[data-filter]');if(!button)return;currentFilter=button.dataset.filter;$$('.filter-pill').forEach(b=>b.classList.toggle('active',b===button));renderActivity();});
$('#reportPeriod').addEventListener('change',renderReports);
$('#addGoalButton').addEventListener('click',addGoal);$('#addBucketButton').addEventListener('click',addBucket);$('#addCategoryButton').addEventListener('click',addCustomCategory);
$('#profileForm').addEventListener('submit',async event=>{event.preventDefault();state.profile.name=$('#profileName').value.trim();state.profile.currency=$('#currencySelect').value;state.profile.baseSalary=Math.max(0,safeNumber($('#baseSalary').value));state.profile.overtimeRate=Math.max(0,safeNumber($('#overtimeRate').value));state.openingBalance=Math.max(0,safeNumber($('#openingBalance').value));await persist();render();showToast('Preferences saved.');});
$('#exportJson').addEventListener('click',exportJson);$('#exportCsv').addEventListener('click',exportCsv);$('#importJson').addEventListener('change',event=>{const file=event.target.files?.[0];if(file)importJson(file);});$('#resetData').addEventListener('click',resetData);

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
  render();
  if('serviceWorker' in navigator && location.protocol!=='file:')navigator.serviceWorker.register('./sw.js').catch(()=>{});
})();
