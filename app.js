// Static application; loads national and municipality data on demand.
let CONFIG,meta,N,M,START,arrays,sel=0,t=2556,metric=0,timer=null,paths=[],caps=[],filter='',view=[0,0,650,560],chartStart=0,chartEnd=0,drag=null,dragged=false;
const NULL=-2147483648,$=id=>document.getElementById(id),fmt=(n,d=1)=>Number.isFinite(n)?n.toLocaleString('nl-NL',{minimumFractionDigits:d,maximumFractionDigits:d}):'—';
let nationalData=null,currentCity=null,loadingToken=0;
async function fetchJSON(path){const r=await fetch(path);if(!r.ok)throw Error(path+': HTTP '+r.status);return r.json()}
async function readChunk(file){const d=await fetchJSON('data/'+file),bin=atob(d.payload),bytes=Uint8Array.from(bin,x=>x.charCodeAt(0));const b=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();if(b.byteLength!==8*d.meta.length*N*4)throw Error('Onverwachte datagrootte');return {meta:d.meta,arrays:Array.from({length:8},(_,k)=>new Int32Array(b,k*d.meta.length*N*4,d.meta.length*N))}}
async function openCity(){const index=Number($('gemeente').value),m=nationalData.meta[index];if(!m.detail){alert('Buurtgegevens voor deze gemeente zijn nog niet gebouwd. Dit is de demonstratieversie.');return}stop();const token=++loadingToken;$('drill').disabled=true;$('period').textContent='Buurtgegevens van '+m.name+' worden geladen…';try{const data=await readChunk(m.detail);if(token!==loadingToken)return;currentCity=m.name;install(data);$('gemeente').value=index;}catch(e){$('period').textContent='Laden mislukt: '+e.message}finally{$('drill').disabled=false}}
function back(){++loadingToken;stop();const old=currentCity;currentCity=null;install(nationalData);pick(Math.max(0,meta.findIndex(m=>m.name===old)))}
function install(data){activeData=data;meta=data.meta;arrays=data.arrays;M=meta.length;filter='';sel=0;caps=[];for(let i=0;i<M;i++)meta[i].hasGas=arrays[6].subarray(i*N,(i+1)*N).some(v=>v!==NULL);
 for(let k=0;k<4;k++){let pos=1,neg=0;for(let i=0;i<M;i++)for(let j=0;j<N;j++){const v=val(k,i,j);if(Number.isFinite(v)){pos=Math.max(pos,v);neg=Math.max(neg,-v)}}caps.push({pos:Math.ceil(pos/10)*10,neg:neg?Math.ceil(neg/10)*10:0})}
 $('wijk').replaceChildren(new Option('Alle wijken',''));for(let w of [...new Set(meta.map(m=>m.wijk))].filter(Boolean).sort((a,b)=>a.localeCompare(b,'nl')))$('wijk').append(new Option(w,w));$('wijk').parentElement.hidden=!currentCity;fillTowns();$('town').previousElementSibling.textContent=currentCity?'Buurt':'Gemeente';$('drill').hidden=!!currentCity;$('back').hidden=!currentCity;$('levelName').textContent=currentCity?currentCity+' · buurten':'Nederland · gemeenten';
 const NS='http://www.w3.org/2000/svg';$('regions').replaceChildren();paths=[];meta.forEach((m,i)=>{let p=document.createElementNS(NS,'path');p.setAttribute('d',m.path||'');p.classList.add('region');p.setAttribute('fill-rule','evenodd');p.setAttribute('role','button');p.setAttribute('aria-label',m.name);p.append(document.createElementNS(NS,'title'));p.onclick=()=>{if(!dragged)pick(i)};p.ondblclick=()=>{if(!currentCity){pick(i);openCity()}};p.onkeydown=e=>{if(e.key==='Enter'){pick(i)}};p.onmouseenter=()=>{$('hover').textContent=m.name+' · '+fmt(val(metric,i,t))+' '+unit(metric)+'/uur'};$('regions').append(p);paths.push(p)});view=[0,0,650,560];applyView();render();}
const labels=['Elektriciteit · afname','Elektriciteit · invoeding','Elektriciteit · net afname','Gas · afname'];
const unit=k=>k===3?'m³':'MWh';
function raw(k,i,h){if(h<0||h>=N)return NaN;let v=arrays[k][i*N+h];return v===NULL?NaN:v}
function duration(h){return h===CONFIG.autumn?2:1}
function val(k,i,h){let a=raw(0,i,h),b=raw(1,i,h);return k===3?raw(5,i,h)/duration(h):(k===2?a-b:k===0?a:b)/1000/duration(h)}
function stamp(h){return new Date(START+h*3600000).toISOString().slice(0,16).replace('T',' ')}
function blend(a,b,x){return 'rgb('+a.map((v,i)=>Math.round(v+(b[i]-v)*x)).join(',')+')'}
function color(v){if(!Number.isFinite(v))return 'url(#missing)';let cap=v<0?caps[metric].neg:caps[metric].pos,x=Math.log1p(Math.abs(v))/Math.log1p(Math.max(1,cap));return blend([239,244,231],v<0?[117,70,153]:metric===3?[153,83,8]:[0,101,80],Math.min(1,x))}
function reason(k,i,h){if(h===CONFIG.spring)return 'Niet-bestaand lokaal uur (zomertijd).';const isGas=k===3,rows=raw(isGas?6:2,i,h);if(!Number.isFinite(rows)){if(isGas&&!meta[i].hasGas)return 'Deze buurt ontbreekt volledig in de gasbron.';return 'Buiten de beschikbare periode van deze bron.'}if(!Number.isFinite(val(k,i,h))){return k===2?'Net afname niet beschikbaar: afname en/of invoeding ontbreekt.':'Bronregels aanwezig, maar de verbruikswaarden ontbreken.'}return ''}
function setT(h){t=Math.max(0,Math.min(N-1,Math.round(h)));render()}
function fillTowns(){const options=meta.map((m,i)=>({m,i})).filter(x=>!filter||x.m.wijk===filter);$('town').replaceChildren(...options.map(({m,i})=>{let o=document.createElement('option');o.value=i;o.textContent=m.name;return o}));if(filter&&meta[sel].wijk!==filter)sel=options[0].i;$('town').value=sel}
function pick(i){sel=i;if(!currentCity)$('gemeente').value=i;if(filter&&meta[i].wijk!==filter){filter='';$('wijk').value='';fillTowns()}$('town').value=i;render()}
function fit(ids){const bb=ids.map(i=>meta[i].bounds),x=Math.min(...bb.map(b=>b[0])),y=Math.min(...bb.map(b=>b[1])),x2=Math.max(...bb.map(b=>b[2])),y2=Math.max(...bb.map(b=>b[3]));const pad=Math.max(3,Math.max(x2-x,y2-y)*.08);view=[x-pad,y-pad,x2-x+2*pad,y2-y+2*pad];applyView()}
function applyView(){$('map').setAttribute('viewBox',view.join(' '))}
function zoom(f){let[x,y,w,h]=view;if(w*f<2||w*f>3000)return;view=[x+w*(1-f)/2,y+h*(1-f)/2,w*f,h*f];applyView()}
function render(){
 $('slider').value=t;$('date').value=stamp(t).slice(0,10);$('hour').value=t%24;
 $('clock').textContent=new Date(START+t*3600000).toLocaleString('nl-NL',{timeZone:'UTC',weekday:'short',day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'});
 $('maptitle').textContent=labels[metric];const isGas=metric===3;
 $('period').textContent=(CONFIG.demo?'DEMONSTRATIE: nationale elektriciteit; alleen Rotterdam heeft buurtgegevens en gas. ':'')+(currentCity?currentCity+' · '+M+' buurten':'Nederland · '+M+' gemeenten')+' · '+unit(metric)+'/uur · arcering = niet beschikbaar';
 paths.forEach((p,i)=>{p.setAttribute('fill',color(val(metric,i,t)));p.classList.toggle('selected',i===sel);p.classList.toggle('filtered',!!filter&&meta[i].wijk!==filter);p.setAttribute('tabindex',filter&&meta[i].wijk!==filter?'-1':'0');p.querySelector('title').textContent=meta[i].name+' · '+(Number.isFinite(val(metric,i,t))?fmt(val(metric,i,t))+' '+unit(metric)+'/uur':reason(metric,i,t));});
 $('selected').textContent=meta[sel].name;$('wijkname').textContent=currentCity?'Wijk: '+meta[sel].wijk:'Open deze gemeente om buurten te bekijken.';$('code').textContent=meta[sel].code+' / BESCHIKBAAR BUURTPROFIEL';
 $('electricStats').hidden=isGas;$('gasStats').hidden=!isGas;$('a').textContent=fmt(val(0,sel,t));$('b').textContent=fmt(val(1,sel,t));$('net').textContent=fmt(val(2,sel,t))+' MWh';$('gas').textContent=fmt(val(3,sel,t));
 const r=reason(metric,sel,t),v=val(metric,sel,t);const suspect=raw(0,sel,t)>Math.max(5*(meta[sel].medianA||0),1000)&&raw(1,sel,t)>Math.max(5*(meta[sel].medianI||0),1000);$('missingStatus').textContent=r||(isGas&&v<0?'Negatieve bronwaarde: ongewijzigd behouden; betekenis niet bevestigd.':!isGas&&suspect?'Controleer brondata: gelijktijdig uitzonderlijk hoge afname en invoeding. Waarden zijn niet gecorrigeerd.':'');if(!meta[sel].path)$('missingStatus').textContent+=' Geen eenduidig gekoppelde kaartgrens.';
 const rows=raw(isGas?6:2,sel,t),qa=100*raw(isGas?7:3,sel,t)/rows,qb=100*raw(4,sel,t)/rows;
 $('qalabel').textContent=isGas?'Gasafname':'Afname';$('qsecond').hidden=isGas;$('qa').textContent=Number.isFinite(qa)?fmt(qa,2)+'%':'—';$('qb').textContent=Number.isFinite(qb)?fmt(qb,2)+'%':'—';$('qba').style.width=(qa||0)+'%';$('qbb').style.width=(qb||0)+'%';
 $('qtext').textContent=Number.isFinite(rows)?fmt(rows,0)+' bronregel'+(rows===1?'':'s')+'. Percentage lege waarden onder bestaande bronregels; niet het aandeel ontbrekende energie.':'Geen bronregels voor deze buurt en dit tijdslot.';
 $('note').style.display=t===CONFIG.autumn||t===CONFIG.spring?'block':'none';
 if(t===CONFIG.autumn){$('note').textContent='Wintertijd: twee uren samengevoegd. Weergave = gemiddelde per uur. Oorspronkelijke som: '+(isGas?fmt(raw(5,sel,t))+' m³ gas':fmt(raw(0,sel,t)/1000)+' MWh afname / '+fmt(raw(1,sel,t)/1000)+' MWh invoeding')+'.'}else{$('note').textContent='Zomertijd: 02:00 werd overgeslagen. Dit tijdslot blijft leeg.'}
 $('hover').textContent=meta[sel].name+' · '+(Number.isFinite(v)?fmt(v)+' '+unit(metric)+'/uur':'Niet beschikbaar');
 const cap=caps[metric],mid=x=>Math.expm1(Math.log1p(x)/2),posColor=isGas?'#995308':'#006550';
 $('bar').style.background=cap.neg>0?'linear-gradient(to right,#754699,#eff4e7,'+posColor+')':'linear-gradient(to right,#eff4e7,'+posColor+')';
 $('ticks').replaceChildren(...(cap.neg>0?[-cap.neg,-mid(cap.neg),0,mid(cap.pos),cap.pos]:[0,mid(cap.pos),cap.pos]).map(x=>{let el=document.createElement('span');el.textContent=fmt(x,Math.abs(x)<10&&x!==0?1:0);return el}));
 $('legendtext').textContent='Vaste logaritmische schaal · '+unit(metric)+'/uur · arcering = niet beschikbaar'+(cap.neg>0?' · paars = negatieve waarde':'');
 $('charttitle').textContent=isGas?'Gasprofiel':'Elektriciteitsprofiel';$('chartkey').textContent=isGas?'Gasafname · m³ per uur':'Groen: afname · paars: invoeding · MWh per uur';renderSummary();drawChart();
}
function stop(){clearInterval(timer);timer=null;$('play').textContent='Afspelen'}
function csvValue(v){return Number.isFinite(v)?v:''}
// Source-year summaries. All energy totals use raw sums (including the repeated hour).
let activeData, nationalTotals, exportJob = null;
let electricityChartMode='split';
function chartSeries(){return metric===3?[3]:electricityChartMode==='net'?[2]:[0,1]}
const summaryCache = new WeakMap();
function sourceValue(data,k,i,h) {
 // Virtual series 8: net energy, only for slots with both source values.
 if(k===8)return sourceValue(data,0,i,h)-sourceValue(data,1,i,h);
 const v=data.arrays[k][i*N+h];
 return v===NULL || v===undefined ? NaN : v;
}
function sumStats(data,i,k) {
 let cache=summaryCache.get(data);if(!cache){cache=new Map();summaryCache.set(data,cache)}
 const key=i+':'+k;if(cache.has(key))return cache.get(key);
 let total=0,valid=0,first=-1,last=-1,missing=0,rows=0;
 const daily=[];
 for(let h=0;h<N;h++){
  const day=Math.floor(h/24);if(!daily[day])daily[day]={hour:day*24,total:0,valid:0,expected:0};
  const v=sourceValue(data,k,i,h),r=sourceValue(data,k===5?6:2,i,h),m=sourceValue(data,k===5?7:k===1?4:3,i,h);
  if(Number.isFinite(r)){daily[day].expected++;rows+=r;if(Number.isFinite(m))missing+=m}
  if(Number.isFinite(v)){total+=v;valid++;daily[day].total+=v;daily[day].valid++;if(first<0)first=h;last=h}
 }
 const result={total:valid?total:NaN,valid,first,last,missing,rows,daily};cache.set(key,result);return result;
}
function prepareNationalTotals(){
 const aa=Array.from({length:8},()=>new Float64Array(N).fill(NaN));
 const coverage={0:new Uint16Array(N),5:new Uint16Array(N)};
 for(const k of [0,1,2,3,4,5,6,7])for(let i=0;i<nationalData.meta.length;i++)for(let h=0;h<N;h++){
  const v=sourceValue(nationalData,k,i,h);if(!Number.isFinite(v))continue;
  aa[k][h]=Number.isFinite(aa[k][h])?aa[k][h]+v:v;
  if(coverage[k])coverage[k][h]++;
 }
 nationalTotals={arrays:aa,meta:[{name:'Nederland'}],coverage};
}
function share(value,total){return Number.isFinite(value)&&Number.isFinite(total)&&total>0?100*value/total:NaN}
function percent(value){return Number.isFinite(value)?fmt(value,3)+'%':'—'}
function municipalityIndex(){return currentCity?nationalData.meta.findIndex(m=>m.name===currentCity):sel}
function renderSummary(){
 const k=metric===3?5:0,isGas=k===5,i=municipalityIndex();
 const chosen=sumStats(activeData,sel,k),national=sumStats(nationalTotals,0,k);
 const localHour=sourceValue(activeData,k,sel,t),nlHour=sourceValue(nationalTotals,k,0,t),cityHour=sourceValue(nationalData,k,i,t);
 const family=isGas?'Gasafname':'Elektriciteitsafname';
 $('summaryTitle').textContent=family+' · '+meta[sel].name;
 $('shareNationalHour').textContent=percent(share(localHour,nlHour));
 $('shareCityHour').textContent=percent(share(localHour,cityHour));
 $('shareCityCard').hidden=!currentCity;
 $('shareCityLabel').textContent='Van '+(currentCity||meta[sel].name)+' · geselecteerd uur';
 $('annualTotal').textContent=fmt(chosen.total/(isGas?1:1000),isGas?0:1)+(isGas?' m³':' MWh');
 $('shareNationalYear').textContent=percent(share(chosen.total,national.total));
 const period=national.first<0?'Geen bronperiode beschikbaar':stamp(national.first)+' t/m '+stamp(national.last);
 $('summaryPeriod').textContent='Bronjaar: '+period+'. Som van beschikbare waarden; geen extrapolatie.';
 const n=nationalTotals.coverage[k][t];
 $('summaryCoverage').textContent='Uurvergelijking: '+n+' van '+nationalData.meta.length+' gemeenten met een waarde. Selectie: '+fmt(chosen.valid,0)+' van '+fmt(national.valid,0)+' beschikbare landelijke tijdslots met een waarde; '+(chosen.rows?fmt(100*chosen.missing/chosen.rows,2)+'% lege bronwaarden.':'geen bronregels.')+' Aandelen betreffen beschikbare brondata, niet noodzakelijk het volledige nationale verbruik. Ook aanwezige waarden kunnen onvolledig zijn.';
 $('export').textContent=currentCity?'Download geselecteerde buurt (CSV)':'Download geselecteerde gemeente (CSV)';
 $('exportCity').hidden=!currentCity;
 $('exportNeighbourhoods').disabled=!!exportJob||!nationalData.meta[i]?.detail;
 $('exportNeighbourhoods').title=nationalData.meta[i]?.detail?'Alle buurten, ook buiten het wijkfilter':'Geen buurtgegevens beschikbaar voor deze gemeente';
}
function installFeatures(){
 $('range').append(new Option('Hele bronjaar · dagtotalen','year'));
 const toggle=document.createElement('div');toggle.id='chartMode';toggle.className='chart-mode';toggle.setAttribute('role','group');toggle.setAttribute('aria-label','Weergave elektriciteitsgrafiek');
 toggle.innerHTML='<button type="button" id="chartSplit" aria-pressed="true" aria-controls="chart" title="Afname en invoeding als twee lijnen">Gesplitst</button><button type="button" id="chartNet" aria-pressed="false" aria-controls="chart" title="Alleen afname min invoeding">Netto</button>';
 $('chart').before(toggle);
 $('chartSplit').onclick=()=>{electricityChartMode='split';drawChart()};$('chartNet').onclick=()=>{electricityChartMode='net';drawChart()};
 const style=document.createElement('style');style.textContent=`
 [hidden]{display:none!important}header>div{min-width:0}header h1{overflow-wrap:anywhere}
 .chart-mode{display:flex;gap:6px;margin:10px 0 3px}.chart-mode button{font-size:12px;padding:6px 14px;border-radius:7px}.chart-mode button[aria-pressed="true"]{background:var(--teal);border-color:var(--teal);color:white}
 .annual-summary{margin-top:20px;padding-top:18px;border-top:1px solid var(--line)}
 .annual-summary h3{margin:0 0 12px;font-size:15px}.summary-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
 .summary-stat{background:#f2f6f1;border-radius:9px;padding:12px;min-width:0}.summary-stat[hidden]{display:none}
 .summary-stat span{display:block;font-size:11px;color:var(--muted);line-height:1.5}.summary-stat strong{display:block;font-size:21px;margin-top:5px;overflow-wrap:anywhere}
 .export-options{display:grid;gap:8px;margin-top:8px}.export-options button{width:100%;white-space:normal}
 #exportStatus{min-height:18px;overflow-wrap:anywhere}#chart{height:215px}
 @media(max-width:420px){.summary-stat strong{font-size:18px}header h1{font-size:23px}}`;
 document.head.append(style);
 const block=document.createElement('section');block.className='annual-summary';block.innerHTML=`
 <h3 id="summaryTitle"></h3><div class="summary-grid">
 <div class="summary-stat"><span>Van Nederland · geselecteerd uur</span><strong id="shareNationalHour"></strong></div>
 <div class="summary-stat" id="shareCityCard"><span id="shareCityLabel"></span><strong id="shareCityHour"></strong></div>
 <div class="summary-stat"><span>Jaarverbruik · beschikbare som</span><strong id="annualTotal"></strong></div>
 <div class="summary-stat"><span>Van Nederland · bronjaar</span><strong id="shareNationalYear"></strong></div></div>
 <p class="subtle" id="summaryPeriod"></p><details class="subtle"><summary>Dekking en betekenis van de percentages</summary><p id="summaryCoverage"></p><p>De uurpercentages vergelijken energie in hetzelfde tijdslot. Dat is ook het aandeel van het gemiddelde vermogen over dat uur. De jaarcijfers tellen de oorspronkelijke energiesommen op; het samengevoegde wintertijduur telt volledig mee. Deze cijfers gaan over afname, ook als de kaart invoeding of netto afname toont.</p></details>`;
 $('note').after(block);
 const exports=document.createElement('div');exports.className='export-options';exports.innerHTML=`
 <button id="exportCity">Download hele gemeente · totaal (CSV)</button>
 <button id="exportNeighbourhoods">Download hele gemeente · per buurt (CSV)</button>
 <p class="subtle">Per buurt: één regel per buurt per uur, voor alle buurten van de gemeente. Energie in kWh; gas in m³. Grote exports worden verdeeld in een ZIP met Excel-geschikte CSV-delen.</p>
 <p class="subtle" id="exportStatus" role="status" aria-live="polite"></p><button id="cancelExport" hidden>Export annuleren</button>`;
 $('export').after(exports);
 $('exportCity').onclick=()=>exportCSV('city');$('exportNeighbourhoods').onclick=()=>exportCSV('neighbourhoods');
 $('cancelExport').onclick=()=>{if(exportJob)exportJob.cancelled=true};
 const guide=$('quick-start');if(guide){const p=document.createElement('p');p.className='subtle';p.textContent='Nieuw: kies Hele bronjaar voor dagtotalen. Kies Gesplitst voor afname en invoeding, of Netto voor alleen net afname. Onder de selectie staan uur- en jaaraandelen. Met de extra downloadknoppen exporteer je de hele gemeente als totaal of per buurt.';guide.append(p)}
}
function chartPoints(){
 const yearly=$('range').value==='year',ks=chartSeries();
 if(yearly){chartStart=0;chartEnd=N;return sumStats(activeData,sel,metric===3?5:0).daily.map((d,i)=>({hour:d.hour,values:ks.map(k=>{const x=sumStats(activeData,sel,k===3?5:k===2?8:k).daily[i];return x?.valid?x.total/(k===3?1:1000):NaN})}))}
 const span=+$('range').value;chartStart=span===24?Math.floor(t/24)*24:Math.min(Math.max(0,N-span),Math.max(0,Math.floor(t/24)*24-72));chartEnd=Math.min(N,chartStart+span);
 return Array.from({length:chartEnd-chartStart},(_,i)=>({hour:chartStart+i,values:ks.map(k=>val(k,sel,chartStart+i))}));
}
function drawChart(){
 const yearly=$('range').value==='year',isGas=metric===3,isNet=!isGas&&electricityChartMode==='net',ks=chartSeries(),points=chartPoints(),canvas=$('chart'),rect=canvas.getBoundingClientRect(),d=devicePixelRatio||1;
 const w=rect.width,h=215,L=58,R=10,T=18,B=30;canvas.width=Math.max(1,w*d);canvas.height=h*d;
 const ctx=canvas.getContext('2d');ctx.scale(d,d);let ymax=1,ymin=0,count=0;
 for(const p of points)for(const v of p.values)if(Number.isFinite(v)){ymax=Math.max(ymax,v);ymin=Math.min(ymin,v);count++}
 ymax*=1.08;ymin*=1.08;
 const x=j=>L+(j-chartStart)/Math.max(1,chartEnd-chartStart-1)*(w-L-R),y=v=>h-B-(v-ymin)/(ymax-ymin)*(h-T-B);
 $('chartMode').hidden=isGas;$('chartSplit').setAttribute('aria-pressed',String(electricityChartMode==='split'));$('chartNet').setAttribute('aria-pressed',String(electricityChartMode==='net'));
 $('charttitle').textContent=(isGas?'Gas':isNet?'Net afname':'Afname en invoeding')+(yearly?' · bronjaar':' · uurprofiel');
 $('chartkey').textContent=(isGas?'Gasafname':isNet?'Blauw: net afname':'Groen: afname · paars: invoeding')+' · '+unit(metric)+(yearly?' per dag · som beschikbare uren':' per uur')+(isNet?' · Alleen tijdslots met beide waarden.':'');
 $('plotHint').textContent=yearly?'Klik in de grafiek om een dag te kiezen. Beweeg over de lijn voor dagtotalen.':'Klik in de grafiek om een uur te kiezen.';
 canvas.setAttribute('aria-label',(isGas?'Gasafname':isNet?'Net afname':'Afname en invoeding')+' · '+(yearly?'dagtotalen over het bronjaar':'uurprofiel')+' van '+meta[sel].name);
 ctx.font='10px system-ui';ctx.fillStyle='#667a74';ctx.strokeStyle='#e4eae4';
 for(let q=0;q<=2;q++){const v=ymin+(ymax-ymin)*q/2;ctx.beginPath();ctx.moveTo(L,y(v));ctx.lineTo(w-R,y(v));ctx.stroke();ctx.fillText(fmt(v,ymax<10?1:0),2,y(v)+3)}
 if(ymin<0){ctx.beginPath();ctx.strokeStyle='#96a79f';ctx.moveTo(L,y(0));ctx.lineTo(w-R,y(0));ctx.stroke()}
 for(let k=0;k<ks.length;k++){
  const series=ks[k];ctx.beginPath();ctx.strokeStyle=series===3?'#995308':series===2?'#2765ad':series===1?'#8662a8':'#137c68';ctx.lineWidth=series===2?2:1.6;ctx.setLineDash([]);let connected=false;
  for(const p of points){const v=p.values[k];if(!Number.isFinite(v)){connected=false;continue}if(!connected)ctx.moveTo(x(p.hour),y(v));else ctx.lineTo(x(p.hour),y(v));connected=true}ctx.stroke();
 }
 ctx.strokeStyle='#bf8d35';ctx.setLineDash([3,3]);ctx.beginPath();ctx.moveTo(x(t),T);ctx.lineTo(x(t),h-B);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle='#667a74';
 const tickCount=yearly?(w<350?3:5):2;
 for(let z=0;z<tickCount;z++){const j=chartStart+Math.round(z*(chartEnd-chartStart-1)/(tickCount-1));ctx.textAlign=z===0?'left':z===tickCount-1?'right':'center';ctx.fillText(yearly?stamp(j).slice(0,10):stamp(j).slice(5),x(j),h-7)}
 if(!count){ctx.textAlign='center';ctx.fillText('Geen beschikbare waarden in deze periode',w/2,80)}
}
function chartHour(e){const r=$('chart').getBoundingClientRect(),q=Math.max(0,Math.min(1,(e.clientX-r.left-58)/Math.max(1,r.width-68))),h=chartStart+Math.round(q*(chartEnd-chartStart-1));return $('range').value==='year'?Math.floor(h/24)*24:h}
function chartHover(e){
 const j=chartHour(e);if($('range').value!=='year'){const ks=chartSeries();$('plotHint').textContent=stamp(j)+' · '+ks.map(k=>(k===3?'gas':k===2?'net afname':k===0?'afname':'invoeding')+': '+fmt(val(k,sel,j))+' '+unit(k)+'/uur').join(' / ');return}
 const ks=chartSeries().map(k=>k===3?5:k===2?8:k),vals=ks.map(k=>{const d=sumStats(activeData,sel,k).daily[Math.floor(j/24)];return (k===5?'gas':k===8?'net afname':k===0?'afname':'invoeding')+': '+fmt(d.valid?d.total/(k===5?1:1000):NaN)+' '+(k===5?'m³':'MWh')+' ('+d.valid+' tijdslots met waarde)'});
 $('plotHint').textContent=stamp(j).slice(0,10)+' · '+vals.join(' / ')+' · dagtotaal beschikbare waarden';
}
const CSV_HEADER='Gemeente;Wijk;Buurt;Bronkloktijd;Elektriciteit_duur_uren;Gas_duur_uren;Afname_kWh_som;Invoeding_kWh_som;Net_afname_kWh_som;Gas_m3_som;Elektriciteit_bronregels;Ontbrekende_afname;Ontbrekende_invoeding;Gas_bronregels;Ontbrekende_gas;Klokstatus';
function csvRow(data,i,j,city,byNeighbourhood){
 const r=k=>sourceValue(data,k,i,j),q=s=>'"'+String(s??'').replaceAll('"','""')+'"';
 return [q(city),q(byNeighbourhood?data.meta[i].wijk:''),q(byNeighbourhood?data.meta[i].name:''),stamp(j),Number.isFinite(r(2))?duration(j):'',Number.isFinite(r(6))?duration(j):'',r(0),r(1),r(0)-r(1),r(5),r(2),r(3),r(4),r(6),r(7),j===CONFIG.spring?'niet_bestaand_lokaal_uur':j===CONFIG.autumn?'twee_uren_samengevoegd':'bronkloktijd'].map(x=>typeof x==='number'?csvValue(x):x).join(';');
}
function downloadBlob(blob,name){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),60000)}
// Store-only ZIP avoids external dependencies and packages oversized Excel exports.
async function zipCSVs(files){
 const parts=[],central=[];let offset=0,centralSize=0;const encoder=new TextEncoder();
 const table=Uint32Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0});
 for(const file of files){
  const bytes=new Uint8Array(await file.blob.arrayBuffer()),name=encoder.encode(file.name);let crc=0xffffffff;for(const b of bytes)crc=table[(crc^b)&255]^(crc>>>8);crc=(crc^0xffffffff)>>>0;
  const make=(size,sig)=>{const a=new Uint8Array(size),v=new DataView(a.buffer);v.setUint32(0,sig,true);return [a,v]};
  const [head,h]=make(30,0x04034b50);h.setUint16(4,20,true);h.setUint16(6,0x800,true);h.setUint32(14,crc,true);h.setUint32(18,bytes.length,true);h.setUint32(22,bytes.length,true);h.setUint16(26,name.length,true);
  const [dir,c]=make(46,0x02014b50);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x800,true);c.setUint32(16,crc,true);c.setUint32(20,bytes.length,true);c.setUint32(24,bytes.length,true);c.setUint16(28,name.length,true);c.setUint32(42,offset,true);
  parts.push(head,name,bytes);central.push(dir,name);offset+=30+name.length+bytes.length;centralSize+=46+name.length;
 }
 const end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,files.length,true);v.setUint16(10,files.length,true);v.setUint32(12,centralSize,true);v.setUint32(16,offset,true);
 return new Blob([...parts,...central,end],{type:'application/zip'});
}
async function exportCSV(mode='selection'){
 if(exportJob)return;stop();const job={cancelled:false};exportJob=job;
 const cityIndex=municipalityIndex(),cityMeta=nationalData.meta[cityIndex],city=cityMeta.name;
 const chosenData=activeData,chosenIndex=sel,wasCity=!!currentCity;
 for(const id of ['export','exportCity','exportNeighbourhoods'])$(id).disabled=true;$('cancelExport').hidden=false;
 const status=s=>{$('exportStatus').textContent=s},check=()=>{if(job.cancelled)throw Error('Export geannuleerd.')};
 try{
  let data,indices,byNeighbourhood;
  if(mode==='neighbourhoods'){
   if(!cityMeta.detail)throw Error('Geen buurtgegevens beschikbaar voor '+city+'.');
   status('Buurtgegevens van '+city+' laden…');data=wasCity?chosenData:await readChunk(cityMeta.detail);check();indices=data.meta.map((_,i)=>i);byNeighbourhood=true;
  }else if(mode==='city'||!wasCity){data=nationalData;indices=[cityIndex];byNeighbourhood=false}
  else{data=chosenData;indices=[chosenIndex];byNeighbourhood=true}
  const safe=s=>s.replace(/[^a-z0-9]/gi,'_'),base='energieprofiel_'+safe(city)+(mode==='neighbourhoods'?'_per_buurt':byNeighbourhood?'_'+safe(data.meta[chosenIndex].name):'_totaal');
  const maxRows=1048575,perFile=Math.max(1,Math.floor(maxRows/N)),files=[];
  for(let begin=0;begin<indices.length;begin+=perFile){
   const chunks=['\ufeff'+CSV_HEADER+'\r\n'];
   for(const i of indices.slice(begin,begin+perFile)){
    let lines=[];
    for(let j=0;j<N;j++){
     lines.push(csvRow(data,i,j,city,byNeighbourhood));
     if(lines.length===2048||j===N-1){chunks.push(lines.join('\r\n')+'\r\n');lines=[];status(city+': '+fmt(indices.indexOf(i)*N+j+1,0)+' / '+fmt(indices.length*N,0)+' regels');await new Promise(resolve=>setTimeout(resolve,0));check()}
    }
   }
   files.push({name:base+(indices.length>perFile?'_deel_'+(files.length+1):'')+'.csv',blob:new Blob(chunks,{type:'text/csv;charset=utf-8'})});
  }
  check();if(files.length===1)downloadBlob(files[0].blob,files[0].name);else{status('CSV-delen verpakken…');const zip=await zipCSVs(files);check();downloadBlob(zip,base+'.zip')}
  status('Export gereed: '+fmt(indices.length*N,0)+' regels'+(files.length>1?' in '+files.length+' CSV-delen (ZIP).':'.'));
 }catch(e){status(e.message||'Export mislukt. Probeer opnieuw.')}finally{exportJob=null;$('cancelExport').hidden=true;for(const id of ['export','exportCity','exportNeighbourhoods'])$(id).disabled=false;renderSummary()}
}

async function boot(){try{
 CONFIG=await fetchJSON('data/manifest.json');N=CONFIG.N;START=Date.parse(CONFIG.start.replace(' ','T')+'Z');nationalData=await readChunk('national.json');prepareNationalTotals();installFeatures();for(let i=0;i<nationalData.meta.length;i++)$('gemeente').append(new Option(nationalData.meta[i].name,i));
 for(let i=0;i<24;i++)$('hour').append(new Option(String(i).padStart(2,'0')+':00',i));$('date').min=stamp(0).slice(0,10);$('date').max=stamp(N-1).slice(0,10);$('slider').max=N-1;install(nationalData);pick(Math.max(0,meta.findIndex(m=>m.name==='Rotterdam')));
 $('gemeente').onchange=()=>{if(currentCity)openCity();else pick(Number($('gemeente').value))};$('drill').onclick=openCity;$('back').onclick=back;
 $('wijk').onchange=e=>{filter=e.target.value;fillTowns();if(filter)fit(meta.map((m,i)=>({m,i})).filter(x=>x.m.wijk===filter).map(x=>x.i));else{view=[0,0,650,560];applyView()}render()};
 $('town').onchange=e=>pick(+e.target.value);$('metric').onchange=e=>{metric=+e.target.value;render()};$('slider').oninput=e=>setT(+e.target.value);
 function inputTime(){const s=$('date').value;if(!s)return;const h=Math.round((Date.parse(s+'T00:00:00Z')-START)/3600000)+Number($('hour').value);if(Number.isFinite(h))setT(h)}$('date').onchange=inputTime;$('hour').onchange=inputTime;
 $('prev').onclick=()=>setT(t-1);$('next').onclick=()=>setT(t+1);$('play').onclick=()=>{if(timer){stop();return}$('play').textContent='Pauzeren';timer=setInterval(()=>{if(t>=N-1){stop();return}setT(t+Number($('step').value))},600)};
 $('range').onchange=drawChart;window.addEventListener('resize',drawChart);
 $('chart').onclick=e=>setT(chartHour(e));$('chart').onmousemove=chartHover;
 $('zoomIn').onclick=()=>zoom(.75);$('zoomOut').onclick=()=>zoom(1.333);$('reset').onclick=()=>{view=[0,0,650,560];applyView()};$('city').onclick=()=>fit([sel]);$('fitSelected').onclick=()=>fit([sel]);
 $('map').onpointerdown=e=>{drag={x:e.clientX,y:e.clientY,view:[...view]};dragged=false};window.addEventListener('pointermove',e=>{if(!drag)return;const r=$('map').getBoundingClientRect(),scale=Math.min(r.width/drag.view[2],r.height/drag.view[3]),dx=(e.clientX-drag.x)/scale,dy=(e.clientY-drag.y)/scale;if(Math.abs(dx)+Math.abs(dy)>1)dragged=true;view=[drag.view[0]-dx,drag.view[1]-dy,drag.view[2],drag.view[3]];applyView()});window.addEventListener('pointerup',()=>{drag=null});$('export').onclick=()=>exportCSV('selection');$('loading').remove();window.atlasReady=true;
 }catch(e){$('loadmsg').textContent='Laden mislukt: '+e.message+'. Open via GitHub Pages of een lokale webserver (python -m http.server 8000).';console.error(e)}}boot();
