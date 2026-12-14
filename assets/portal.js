/* AG owner portal renderer. Shared by every project; data comes from <project>/data.js (window.D).
   Edit only here, never per project. Schema version is checked so an old data.js fails loudly. */
(function(){
const SCHEMA=2;
const D=window.D;
if(!D||D.schema!==SCHEMA){document.body.innerHTML='<p style="padding:40px;font-family:sans-serif">Portal data is missing or out of date.</p>';return;}
const $=s=>document.querySelector(s);
const fmt=n=>n===0?"–":(n<0?"(":"")+"$"+Math.abs(Math.round(n)).toLocaleString("en-US")+(n<0?")":"");
function fmtTick(v,st){if(!v)return "0";if(st>=1e6||(Math.abs(v)>=1e6&&st>=1e5)){const d=st>=1e6?0:st%1e5?2:1;return "$"+(v/1e6).toFixed(d)+"M";}if(Math.abs(v)>=1e6)return "$"+(v/1e6).toFixed(2)+"M";return "$"+Math.round(v/1e3)+"K";}
const pct=(a,b)=>b?(a/b*100):0;
const noYear=s=>String(s).replace(/,?\s*\d{4}$/,"");
function el(tag,attrs={},text){const e=document.createElement(tag);for(const k in attrs){if(k==="class")e.className=attrs[k];else e.setAttribute(k,attrs[k]);}if(text!=null)e.textContent=text;return e;}
function nice(x){const e=Math.pow(10,Math.floor(Math.log10(x)));const f=x/e;return (f<=1?1:f<=2?2:f<=2.5?2.5:f<=5?5:10)*e;}
function ticks(lo,hi,n){if(hi<=lo)hi=lo+1;const st=nice((hi-lo)/n);const a=Math.floor(lo/st)*st,b=Math.ceil(hi/st)*st;const out=[];for(let v=a;v<=b+st/2;v+=st)out.push(+v.toFixed(6));return out;}
const ns="http://www.w3.org/2000/svg";
const mk=(t,a)=>{const e=document.createElementNS(ns,t);for(const k in a)e.setAttribute(k,a[k]);return e;};

/* tabs */
const P=D.project;
if(D.payments){$('nav.tabs button[data-t="payments"]').hidden=false;$("#payments").hidden=false;}
function go(t){document.querySelectorAll("section.panel").forEach(s=>s.classList.toggle("on",s.id===t));document.querySelectorAll("nav.tabs button").forEach(b=>b.setAttribute("aria-selected",b.dataset.t===t));window.scrollTo({top:0,behavior:"smooth"});drawAll();}
document.querySelectorAll("nav.tabs button").forEach(b=>b.onclick=()=>go(b.dataset.t));
document.querySelectorAll("[data-go]").forEach(b=>b.onclick=()=>go(b.dataset.go));

/* hero */
document.title=P.name+" · Owner Portal";
$("#asof").textContent="Updated "+P.as_of;
$("#pname").textContent=P.name;
$("#psub").textContent=[P.scope,P.city].filter(Boolean).join(" · ");
const num=v=>typeof v==="number"?v.toLocaleString("en-US"):v;
[["Commenced",P.commencement],["Target completion",P.target],["Bedrooms / baths",P.bedrooms!=null&&P.bathrooms!=null?P.bedrooms+" / "+P.bathrooms:null],["Under A/C",P.under_ac?num(P.under_ac)+" SF":null],["Total",P.total_sf?num(P.total_sf)+" SF":null],["Lot",P.lot_sf?num(P.lot_sf)+" SF":null]].filter(([,v])=>v).forEach(([k,v])=>{const s=el("span");s.append(k+" ");s.append(el("b",{},v));$("#facts").append(s);});
if(P.cupix){$("#tourbtn").href=P.cupix;$("#tourbtn2").href=P.cupix;}else{$("#tourbtn").remove();document.querySelectorAll(".tourblock").forEach(e=>e.remove());}

function kpi(box,lbl,val,note,accent){const k=el("div",{class:"kpi"+(accent?" accent":"")});k.append(el("div",{class:"lbl"},lbl),el("div",{class:"val"},val));if(note)k.append(el("div",{class:"note"},note));box.append(k);}

/* overview */
const G=D.grand;
const dev=G.cost-G.adjusted;
kpi($("#kpis"),"Projected total cost",fmt(G.cost),"Adjusted budget "+fmt(G.adjusted),true);
kpi($("#kpis"),"Budget deviation",Math.abs(dev)<1.5?"–":(dev>0?"+":"−")+fmt(Math.abs(dev)),Math.abs(dev)<1.5?"On adjusted budget":(Math.abs(pct(dev,G.adjusted))<.05?"less than 0.1%":(dev>0?"+":"−")+Math.abs(pct(dev,G.adjusted)).toFixed(1)+"%")+" "+(dev>0?"over":"under")+" adjusted budget");
kpi($("#kpis"),"Paid to date",fmt(G.paid),pct(G.paid,G.cost).toFixed(1)+"% of projected cost");
kpi($("#kpis"),"Project account balance",fmt(P.account_balance),"Available funds");
const pb=$("#progbars");
[["Physical progress (site estimate)",P.physical_progress,""],["Paid vs. projected cost",pct(G.paid,G.cost),"light"],["Capital called vs. total",pct(D.cc_total,D.cc_total+D.cc_balance),"light"]].forEach(([l,v,c])=>{v=Math.max(0,Math.min(100,v||0));const r=el("div",{class:"prog-row"});const t=el("div",{class:"prog-top"});t.append(el("span",{},l),el("span",{},v.toFixed(0)+"%"));const tr=el("div",{class:"track"});const f=el("div",{class:"fill "+c});f.style.width=v+"%";tr.append(f);r.append(t,tr);pb.append(r);});
const W=D.weeks[0];
$("#wkdate").textContent=W.date;
W.done.forEach(x=>$("#wkdone").append(el("li",{},x)));
$("#wknext").textContent=(W.next||[]).join(" ")||"–";

function photos(box,list){list.forEach(([src,cap,dt])=>{const f=el("figure",{class:"photo"});const i=el("img",{alt:cap,loading:"lazy"});i.src=src;const c=el("figcaption");c.append(el("b",{},cap),el("span",{class:"small"},dt));f.append(i,c);f.onclick=()=>{const lb=$("#lb");lb.querySelector("img").src=i.src;lb.querySelector("p").textContent=cap+" · "+dt;lb.classList.add("on");};box.append(f);});}
if(D.photos.length){photos($("#photos1"),D.photos.slice(0,4));photos($("#photos2"),D.photos);}else{$("#photos1h").remove();$("#photos1").remove();$("#photos2").append(el("p",{class:"muted"},"Photos will be added as work progresses."));}
$("#lb").onclick=()=>$("#lb").classList.remove("on");

/* weeks */
D.weeks.forEach((w,i)=>{const c=el("div",{class:"week"+(i===0?" open":"")});const h=el("div",{class:"week-h"});h.append(el("span",{class:"d"},"Week of "+w.date));const m=el("span",{class:"m"});m.append(el("span",{},"Paid "+fmt(w.paid)),el("span",{},"Balance "+fmt(w.balance)),el("span",{},"Progress "+w.progress+"%"));h.append(m);h.onclick=()=>c.classList.toggle("open");const b=el("div",{class:"week-b"});const g=el("div",{class:"cols3"});[["Completed this week",w.done],["Coming up",w.next],["After that",w.after]].forEach(([t,arr])=>{const col=el("div");col.append(el("div",{class:"colhead"},t));const ul=el("ul",{class:"list"});(arr||[]).forEach(x=>ul.append(el("li",{},x)));col.append(ul);g.append(col);});b.append(g);if(w.report){const r=el("div",{class:"small",style:"margin-top:12px"},"Sent with this update: ");const rp=(D.reports.find(z=>z[0]===w.report)||[])[2];r.append(rp?el("a",{href:rp,target:"_blank",rel:"noopener",style:"color:var(--white)"},w.report):w.report);b.append(r);}c.append(h,b);$("#weeks").append(c);});

/* tooltip helper */
function tipFor(box){let t=box.querySelector(".tip");if(!t){t=el("div",{class:"tip"});box.append(t);}return t;}
function showTip(box,t,x,y,lines){t.innerHTML="";lines.forEach((line,i)=>{const d=el("div");if(i===0)d.append(el("b",{},line));else d.textContent=line;t.append(d);});t.style.display="block";const bw=box.clientWidth;let left=x+12;if(left+t.offsetWidth>bw)left=x-t.offsetWidth-12;t.style.left=Math.max(0,left)+"px";t.style.top=Math.max(0,y-10)+"px";}

/* trend chart: scales follow the data */
function drawTrend(){const box=$("#trend");if(!box.clientWidth)return;if(D.weeks.length<2){if(!box.querySelector("p"))box.append(el("p",{class:"muted",style:"margin:0"},"The chart starts with the second weekly update."));box.nextElementSibling&&(box.nextElementSibling.style.display="none");return;}box.querySelectorAll("svg").forEach(s=>s.remove());const ws=[...D.weeks].reverse();const n=ws.length;const w=box.clientWidth,h=Math.max(220,Math.min(300,w*.38)),m={l:56,r:44,t:16,b:30};const svg=document.createElementNS(ns,"svg");svg.setAttribute("viewBox",`0 0 ${w} ${h}`);
const paids=ws.map(d=>d.paid),progs=ws.map(d=>d.progress);
let lo=Math.min(...paids),hi=Math.max(...paids);const padv=Math.max((hi-lo)*.08,hi*.02,1000);const yt=ticks(Math.max(0,lo-padv),hi+padv,5);const ymin=yt[0],ymax=yt[yt.length-1];
let plo=Math.min(...progs),phi=Math.max(...progs);const pt=ticks(Math.max(0,plo-3),Math.min(100,phi+3),4);const pmin=pt[0],pmax=pt[pt.length-1];
const x=i=>n>1?m.l+i*(w-m.l-m.r)/(n-1):(m.l+w-m.r)/2;const y=v=>h-m.b-(v-ymin)/(ymax-ymin)*(h-m.t-m.b);const y2=v=>h-m.b-(v-pmin)/(pmax-pmin||1)*(h-m.t-m.b);
yt.forEach(v=>{svg.append(mk("line",{x1:m.l,x2:w-m.r,y1:y(v),y2:y(v),stroke:"rgba(109,113,119,.14)"}));const t=mk("text",{x:m.l-8,y:y(v)+4,"text-anchor":"end",fill:"#6d7177","font-size":"11"});t.textContent=fmtTick(v,yt[1]-yt[0]);svg.append(t);});
pt.forEach(v=>{const t=mk("text",{x:w-m.r+8,y:y2(v)+4,fill:"#6d7177","font-size":"11"});t.textContent=v+"%";svg.append(t);});
const every=Math.ceil(n/(w<560?6:12));ws.forEach((d,i)=>{if(i%every&&i!==n-1)return;const t=mk("text",{x:x(i),y:h-8,"text-anchor":"middle",fill:"#6d7177","font-size":"11"});t.textContent=noYear(d.date);svg.append(t);});
if(n>1){svg.append(mk("path",{d:ws.map((d,i)=>(i?"L":"M")+x(i)+","+y2(d.progress)).join(""),fill:"none",stroke:"#a7a9ac","stroke-width":2,"stroke-dasharray":"4 4"}));
svg.append(mk("path",{d:ws.map((d,i)=>(i?"L":"M")+x(i)+","+y(d.paid)).join(""),fill:"none",stroke:"#9b1b02","stroke-width":2.5}));}
const tip=tipFor(box);const cw=n>1?(w-m.l-m.r)/(n-1):(w-m.l-m.r);
ws.forEach((d,i)=>{svg.append(mk("circle",{cx:x(i),cy:y(d.paid),r:4,fill:"#9b1b02"}));svg.append(mk("circle",{cx:x(i),cy:y2(d.progress),r:3,fill:"#a7a9ac"}));const hit=mk("rect",{x:x(i)-cw/2,y:m.t,width:cw,height:h-m.t-m.b,fill:"transparent"});hit.addEventListener("mousemove",()=>showTip(box,tip,x(i),y(d.paid),["Week of "+d.date,"Paid to date "+fmt(d.paid),"Account balance "+fmt(d.balance),"Physical progress "+d.progress+"%"]));hit.addEventListener("mouseleave",()=>tip.style.display="none");svg.append(hit);});
box.prepend(svg);}

/* budget */
const C=D.construction,F=D.gc_fee;
kpi($("#bkpis"),"Original budget",fmt(G.estimate),"Construction + GC fee");
kpi($("#bkpis"),"Change orders",fmt(C.co),"Approved, included in adjusted budget");
kpi($("#bkpis"),"Adjusted budget",fmt(G.adjusted),"",true);
kpi($("#bkpis"),"Balance to pay",fmt(G.balance),"Projected cost minus paid");
function rowCells(tr,cells,cls){cells.forEach((c,i)=>{const td=el("td",{class:cls&&cls[i]||""});if(c instanceof Node)td.append(c);else td.textContent=c;tr.append(td);});}
function devCell(cost,adj){const d=cost-adj;return el("span",{class:d>1.5?"pos":d<-1.5?"neg":""},Math.abs(d)<1.5?"–":(d>0?"+":"")+fmt(d));}
function compCell(paid,cost){const p=cost?paid/cost*100:0;const s=el("span");s.append(cost?p.toFixed(0)+"%":"–");const mb=el("span",{class:"minibar"});const i=el("i");i.style.width=Math.min(100,p)+"%";mb.append(i);s.append(mb);return s;}
let bfilter="all";
function drawTable(){const t=$("#btable");t.innerHTML="";const hr=el("tr");["Division","Original","Change orders","Adjusted","Projected cost","Deviation","Paid","Complete"].forEach(h=>hr.append(el("th",{},h)));const th=el("thead");th.append(hr);t.append(th);const tb=el("tbody");
D.divs.filter(d=>{const adj=d[2]+d[3];if(bfilter==="dev")return d[4]-adj>1.5;if(bfilter==="co")return d[3]>0;if(bfilter==="open")return d[5]===0;return true;}).forEach(d=>{const adj=d[2]+d[3];const tr=el("tr",{class:"div"});const nm=el("span");nm.append(el("span",{class:"caret"},"›"),d[0]+"  "+d[1]);rowCells(tr,[nm,fmt(d[2]),fmt(d[3]),fmt(adj),fmt(d[4]),devCell(d[4],adj),fmt(d[5]),compCell(d[5],d[4])]);tb.append(tr);const kids=d[6].map(c=>{const r=el("tr",{class:"child"});r.style.display="none";rowCells(r,[c[0],"","",fmt(c[1]),fmt(c[2]),devCell(c[2],c[1]),fmt(c[3]),compCell(c[3],c[2])]);tb.append(r);return r;});tr.onclick=()=>{const o=tr.classList.toggle("open");kids.forEach(k=>k.style.display=o?"":"none");};});
if(bfilter==="all"){[["Construction total",C.estimate,C.co,C.adjusted,C.cost,C.paid],["GC fee",F.estimate,0,F.adjusted,F.cost,F.paid],["Total",G.estimate,C.co,G.adjusted,G.cost,G.paid]].forEach(r=>{const tr=el("tr",{class:"total"});rowCells(tr,[r[0],fmt(r[1]),fmt(r[2]),fmt(r[3]),fmt(r[4]),devCell(r[4],r[3]),fmt(r[5]),compCell(r[5],r[4])]);tb.append(tr);});}
t.append(tb);}
document.querySelectorAll("#bfilters .chip").forEach(c=>c.onclick=()=>{bfilter=c.dataset.f;document.querySelectorAll("#bfilters .chip").forEach(x=>x.classList.toggle("on",x===c));drawTable();});
drawTable();

function drawDivChart(){const box=$("#divchart");if(!box.clientWidth)return;box.querySelectorAll("svg").forEach(s=>s.remove());const thr=Math.min(20000,G.cost*.004);const rows=D.divs.filter(d=>d[4]>thr).sort((a,b)=>b[4]-a[4]);if(!rows.length)return;const w=box.clientWidth,rh=26,m={l:Math.min(210,w*.42),r:16,t:6,b:6};const h=m.t+m.b+rows.length*rh;const svg=document.createElementNS(ns,"svg");svg.setAttribute("viewBox",`0 0 ${w} ${h}`);const max=rows[0][4];const sx=v=>Math.min(v,max)/max*(w-m.l-m.r);const tip=tipFor(box);
rows.forEach((d,i)=>{const yy=m.t+i*rh;const lbl=mk("text",{x:m.l-10,y:yy+16,"text-anchor":"end",fill:"#a7a9ac","font-size":"12"});const maxc=Math.floor(m.l/7);lbl.textContent=d[1].length>maxc?d[1].slice(0,maxc-1)+"…":d[1];svg.append(lbl);svg.append(mk("rect",{x:m.l,y:yy+5,width:sx(d[4]),height:14,rx:3,fill:"#303030"}));svg.append(mk("rect",{x:m.l,y:yy+5,width:sx(d[5]),height:14,rx:3,fill:"#9b1b02"}));const hit=mk("rect",{x:0,y:yy,width:w,height:rh,fill:"transparent"});hit.addEventListener("mousemove",e=>{const r=box.getBoundingClientRect();showTip(box,tip,e.clientX-r.left,yy,[d[1],"Projected cost "+fmt(d[4]),"Paid "+fmt(d[5])+" ("+(d[4]?d[5]/d[4]*100:0).toFixed(0)+"%)"]);});hit.addEventListener("mouseleave",()=>tip.style.display="none");svg.append(hit);});
box.prepend(svg);}

/* capital calls */
const CS=D.capital,lastC=CS[CS.length-1];
kpi($("#ckpis"),"Called to date",fmt(D.cc_total),CS.length+(CS.length===1?" call":" calls"),true);
kpi($("#ckpis"),"Remaining to call",fmt(D.cc_balance),"Based on projected cost");
kpi($("#ckpis"),"Share called",pct(D.cc_total,D.cc_total+D.cc_balance).toFixed(1)+"%","Of total projected cost");
kpi($("#ckpis"),"Last call",lastC?fmt(lastC[3]):"–",lastC?(lastC[2]?"Received "+lastC[2]:"Requested "+lastC[1]):"");
(function(){const t=$("#cctable");const hr=el("tr");["Call","Requested","Received","Amount","Cumulative"].forEach(h=>hr.append(el("th",{},h)));const th=el("thead");th.append(hr);t.append(th);const tb=el("tbody");let cum=0;CS.forEach(c=>{cum+=c[3];const tr=el("tr");rowCells(tr,["Capital call "+c[0],c[1],c[2]||"Pending",fmt(c[3]),fmt(cum)]);tb.append(tr);});const tr=el("tr",{class:"total"});rowCells(tr,["Total","","",fmt(D.cc_total),""]);tb.append(tr);t.append(tb);})();
function drawCC(){const box=$("#ccchart");if(!box.clientWidth||!CS.length)return;box.querySelectorAll("svg").forEach(s=>s.remove());const w=box.clientWidth,h=Math.max(200,Math.min(260,w*.34)),m={l:52,r:12,t:12,b:28};const svg=document.createElementNS(ns,"svg");svg.setAttribute("viewBox",`0 0 ${w} ${h}`);const yt=ticks(0,Math.max(...CS.map(c=>c[3])),4);const max=yt[yt.length-1];const bw=(w-m.l-m.r)/Math.max(CS.length,4);const y=v=>h-m.b-v/max*(h-m.t-m.b);const tip=tipFor(box);
yt.forEach(v=>{svg.append(mk("line",{x1:m.l,x2:w-m.r,y1:y(v),y2:y(v),stroke:"rgba(109,113,119,.14)"}));const t=mk("text",{x:m.l-8,y:y(v)+4,"text-anchor":"end",fill:"#6d7177","font-size":"11"});t.textContent=fmtTick(v,yt[1]-yt[0]);svg.append(t);});
CS.forEach((c,i)=>{const x=m.l+i*bw+bw*.2;svg.append(mk("rect",{x,y:y(c[3]),width:bw*.6,height:h-m.b-y(c[3]),rx:4,fill:"#9b1b02"}));const t=mk("text",{x:x+bw*.3,y:h-9,"text-anchor":"middle",fill:"#6d7177","font-size":"11"});t.textContent="#"+c[0];svg.append(t);const hit=mk("rect",{x:m.l+i*bw,y:m.t,width:bw,height:h-m.t-m.b,fill:"transparent"});hit.addEventListener("mousemove",()=>showTip(box,tip,x+bw*.3,y(c[3]),["Capital call "+c[0],fmt(c[3]),c[2]?"Received "+c[2]:"Requested "+c[1]]));hit.addEventListener("mouseleave",()=>tip.style.display="none");svg.append(hit);});
box.prepend(svg);}

/* payments (only for projects whose financial report has a Payments tab) */
if(D.payments){const Y=D.payments;const rows=Y.rows;let pf="All";
kpi($("#pkpis"),"Total expenses",fmt(Y.total_expenses),"Paid to date",true);
kpi($("#pkpis"),"Capital received",fmt(Y.capital_received),Y.received_from||"");
kpi($("#pkpis"),"Account balance",fmt(Y.account_balance),"Capital received minus expenses");
kpi($("#pkpis"),"Transactions",String(rows.length),"Payments and deposits");
["All","Payments","Capital received"].forEach(g=>{const c=el("button",{class:"chip"+(g==="All"?" on":"")},g);c.onclick=()=>{pf=g;document.querySelectorAll("#pfilters .chip").forEach(x=>x.classList.toggle("on",x===c));drawPay();};$("#pfilters").append(c);});
function drawPay(){const t=$("#ptable");t.innerHTML="";const hr=el("tr");["Description","Trade","Vendor / source","Date","Capital call","Amount"].forEach(h=>hr.append(el("th",{},h)));const th=el("thead");th.append(hr);t.append(th);const tb=el("tbody");let tot=0;rows.filter(r=>pf==="All"||(pf==="Payments"?r[6]==="out":r[6]==="in")).forEach(r=>{tot+=r[6]==="in"&&pf==="All"?0:r[4];const tr=el("tr");rowCells(tr,[r[3]||"–",r[1],r[2],r[0],r[5]||"–",el("span",{class:r[6]==="in"?"neg":""},fmt(r[4]))]);tb.append(tr);});t.append(tb);}
drawPay();}

/* inspections */
const I=D.inspections;const appr=I.filter(x=>x[2]==="Approved").length;
kpi($("#ikpis"),"Approved",String(appr),"of "+I.length+" inspections",true);
kpi($("#ikpis"),"Pending",String(I.length-appr),"Scheduled as work advances");
const dval=s=>{const t=Date.parse(s);return isNaN(t)?0:t;};
const lastA=I.filter(x=>x[2]==="Approved"&&dval(x[3])).sort((a,b)=>dval(a[3])-dval(b[3])).slice(-1)[0];
kpi($("#ikpis"),"Most recent approval",lastA?lastA[0]+" · "+lastA[1]:"–",lastA?lastA[3]:"");
const groups=[...new Set(I.map(x=>x[0]))];let ifilter="All";
["All",...groups].forEach(g=>{const c=el("button",{class:"chip"+(g==="All"?" on":"")},g);c.onclick=()=>{ifilter=g;document.querySelectorAll("#ifilters .chip").forEach(x=>x.classList.toggle("on",x===c));drawInsp();};$("#ifilters").append(c);});
function drawInsp(){const t=$("#itable");t.innerHTML="";const hr=el("tr");["Inspection","Trade","Status","Date / note"].forEach(h=>hr.append(el("th",{},h)));const th=el("thead");th.append(hr);t.append(th);const tb=el("tbody");I.filter(x=>ifilter==="All"||x[0]===ifilter).forEach(x=>{const tr=el("tr");rowCells(tr,[x[1],x[0],el("span",{class:"badge "+(x[2]==="Approved"?"ok":"pend")},x[2]),x[3]||"–"]);tb.append(tr);});t.append(tb);}
drawInsp();

/* reports */
if(D.reports.length){const r=$("#reports");D.reports.forEach(x=>{const d=el("div",{style:"display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid var(--grid)"});const left=el("div",{});left.append(x[2]?el("a",{href:x[2],target:"_blank",rel:"noopener",style:"color:var(--white);font-weight:600;text-decoration:none"},x[0]):el("span",{},x[0]),el("div",{class:"small"},x[1]));d.append(left);if(x[2])d.append(el("a",{class:"btn ghost",href:x[2],target:"_blank",rel:"noopener",style:"padding:8px 14px;white-space:nowrap"},"View PDF"));r.append(d);});r.append(el("p",{class:"small",style:"margin:12px 0 0"},"Each monthly report is sent with the first weekly update of the following month."));}else{document.querySelectorAll(".reportsblock").forEach(e=>e.remove());}

function drawAll(){drawTrend();drawDivChart();drawCC();}
let rt;window.addEventListener("resize",()=>{clearTimeout(rt);rt=setTimeout(drawAll,150);});
drawAll();
})();
