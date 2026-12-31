import {useState} from "react";

export type Line = { title:string; qty:number; price:number };
export type DemoModel = {
 company:string; trade:string; job:string; logo:string; colour:string;
 items:Line[]; vat:boolean; acceptance:boolean; invoice:boolean; review:boolean;
 mode?:string; deposit?:number;
};
function pack(id:string,trade:string,company:string,job:string,rows:[string,number,number][]){
 return {id,trade,company,job,items:rows.map(([title,qty,price])=>({title,qty,price}))};
}
export const examples=[
 pack("roofer","Roofing","Beacon Roofing","Chimney and ridge repair",[["Replacement slates",14,14],["Re-bed ridge · metre",8,40],["Lead flashing · metre",2,75],["Scaffold access",1,520]]),
 pack("plumber","Plumbing","Brook Plumbing","Replace two radiators",[["Panel radiator",2,145],["Valve set",2,34],["Labour · hour",5,55],["Drain and refill",1,85]]),
 pack("electrician","Electrical","Cove Electrical","Kitchen second fix",[["Double socket",6,36],["Downlight",8,42],["Testing",1,95]]),
 pack("plasterer","Plastering","Vale Plastering","Skim the front room",[["Wall skim · m²",38,16],["Ceiling · m²",16,20],["Prep and protection",1,75]]),
 pack("builder","Building","Hill Building Co","Rebuild the garden wall",[["Bricks · hundred",6,108],["Labour · day",3,250],["Skip",1,240]]),
 pack("painter","Decorating","Orchard Decorating","Hall, stairs and landing",[["Preparation · hour",5,35],["Emulsion · 5 litres",3,48],["Decoration · day",2,195]])
];
const gbp=(p:number)=>(p/100).toLocaleString("en-GB",{style:"currency",currency:"GBP"});
const cost=(i:Line)=>Math.round(i.qty*Math.round(i.price*100));
export function sums(items:Line[],vat:boolean,percent:number){
 const net=items.reduce((a,i)=>a+cost(i),0);
 const tax=vat?Math.round(net/5):0,total=net+tax;
 return {net,tax,total,deposit:Math.round(total*percent/100)};
}
export function Demo({model:m}:{model:DemoModel}){
 const [items,setItems]=useState(m.items);
 const [stage,setStage]=useState(0);
 const [date,setDate]=useState("");
 const [paid,pay]=useState(false);
 const [review,show]=useState(false);
 const [tab,open]=useState("Quote");
 const percent=m.deposit??0;
 const {net,tax,total,deposit}=sums(items,m.vat,percent);
 const editable=stage===0&&tab==="Quote";
 const valid=total>0&&items.every(i=>i.title.trim()&&i.qty>0&&i.price>=0);
 const move=(next:number,screen:string)=>{setStage(next);open(screen)};
 const update=(idx:number,change:Partial<Line>)=>setItems(items.map((v,i)=>i===idx?{...v,...change}:v));
 const reset=()=>{setItems(m.items);move(0,"Quote");setDate("");pay(false);show(false)};
 const action="qp-action",status=["Draft","Customer view","Won","Finished","Invoiced","Paid"][stage];
 const balance=stage===5?0:total-(paid?deposit:0);
 return <section className="qpd" aria-label="QuoteProper practice job">
 <style>{`
 .qpd{font:15px/1.45 Archivo,Arial,sans-serif;color:#17181b;background:white;border:1px solid #dadad6;border-radius:16px;overflow:hidden;overflow-wrap:anywhere;box-shadow:0 10px 30px #15181b0a}
 .qpd *{box-sizing:border-box}.qpd h2,.qpd p{margin:0;color:inherit}.qpd h2{font:bold 23px/1.15 Archivo,Arial,sans-serif;letter-spacing:-.03em}
 .qpd .qp-row{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
 .qpd .qp-pane{padding:18px;display:grid;gap:16px;grid-template-columns:minmax(0,1fr)}
 .qpd button,.qpd input{font:inherit;color:inherit;border-radius:8px;padding:9px 11px;min-height:42px;border:1px solid #cecfce;background:white;max-width:100%}
 .qpd button{cursor:pointer;font-weight:600}.qpd button:disabled{opacity:.45;cursor:default}
 .qpd button:hover:enabled{border-color:#17181b}.qpd button.qp-action{background:#ffd400;border-color:#ffd400;color:#111}
 .qpd nav{display:flex;flex-wrap:wrap;gap:3px;background:#151619;padding:9px}.qpd nav button{flex:1;border:0;padding:7px 5px;background:transparent;color:#fff;font-size:14px}.qpd nav button[aria-pressed=true]{color:#111;background:#ffd400}
 .qpd .qp-item{border-bottom:1px solid #e4e4e1;padding-bottom:13px;display:grid;gap:8px;grid-template-columns:minmax(0,1fr)}
 .qpd label,.qpd small{font-size:13px;color:#51565c}.qpd input{display:block;min-width:0;width:100%;color:#16171b;font-size:16px}
 .qpd .qp-sum{padding:14px;background:#f5f5f1;border-radius:10px;font-variant-numeric:tabular-nums;display:grid;gap:6px}
 .qpd button:focus-visible,.qpd input:focus-visible{outline:3px solid #3774db;outline-offset:-3px}
 `}</style>
 <nav aria-label="Demo screens">{["Quote","Customer","Diary","Money"].map(s=><button type="button" key={s} aria-pressed={tab===s} onClick={()=>open(s)}>{s}</button>)}</nav>
 <div className="qp-pane">
 <div className="qp-row"><strong>QuoteProper · Demo</strong><button onClick={reset}>Reset</button></div>
 <div style={{borderLeft:"5px solid "+m.colour,paddingLeft:13}}>
 {/^data:image\/(png|jpeg|webp);base64,/.test(m.logo)&&<img src={m.logo} alt="" style={{maxWidth:"100%",maxHeight:60,marginBottom:10}}/>}
 <small>{m.trade} · {status}</small><h2>{m.company}</h2>
 <p>{m.job}</p></div>
 {(tab==="Quote"||tab==="Customer")&&<>
 <div className="qp-row"><b>{stage>=4?"Invoice":"Quote"} #001</b><small>For Alex Taylor · Example</small></div>
 {items.map((item,i)=><div className="qp-item" key={i}>
 {editable?<><input aria-label={"Description "+(i+1)} maxLength={100} value={item.title} onChange={e=>update(i,{title:e.target.value})}/>
 <div className="qp-row"><label style={{width:"24%"}}>Qty<input type="number" min="0" max="9999" step=".01" value={item.qty||""} onChange={e=>update(i,{qty:Math.min(9999,Math.max(0,Number(e.target.value)))})}/></label>
 <label style={{width:"37%"}}>Unit £<input type="number" min="0" step=".01" value={item.price||""} onChange={e=>update(i,{price:Math.min(1000000,Math.max(0,Number(e.target.value)))})}/></label>
 <button disabled={items.length===1} aria-label={"Remove line "+(i+1)} onClick={()=>setItems(items.filter((_,j)=>j!==i))}>×</button></div></>:<b>{item.title}</b>}
 <div className="qp-row"><small>{item.qty} × {gbp(Math.round(item.price*100))}</small><strong>{gbp(cost(item))}</strong></div></div>)}
 {editable&&items.length<40&&<button onClick={()=>setItems([...items,{title:"",qty:1,price:0}])}>+ Add a line</button>}
 <div className="qp-sum" aria-live="polite">{m.vat&&<><div className="qp-row"><span>Net</span>{gbp(net)}</div><div className="qp-row"><span>VAT 20%</span>{gbp(tax)}</div></>}
 <div className="qp-row"><b>Total</b><b style={{fontSize:21}}>{gbp(total)}</b></div>
 <small>{stage>=4?"Balance due "+gbp(balance):percent?gbp(deposit)+" on booking · "+gbp(total-deposit)+" on completion":"Payment on completion"}</small></div>
 {stage===0&&tab==="Quote"&&<button className={action} disabled={!valid} onClick={()=>move(1,"Customer")}>Preview as customer →</button>}
 {tab==="Customer"&&stage<=1&&<div className="qp-row"><button onClick={()=>move(0,"Quote")}>Edit quote</button>{m.acceptance&&<button className={action} disabled={!valid} onClick={()=>move(2,"Diary")}>Simulate acceptance</button>}</div>}
 {stage===1&&tab==="Quote"&&<button onClick={()=>move(0,"Quote")}>Edit quote</button>}
 {stage===2&&<button onClick={()=>open("Diary")}>Open diary</button>}
 {stage>=3&&<button onClick={()=>open("Money")}>View balance</button>}
 </>}
 {tab==="Diary"&&<>{stage<2?<p>{m.acceptance?"Accept the practice quote in Customer to book this job.":"Choose a date to try the diary."}</p>:<p>{stage===2?"Quote accepted. Choose a start date.":"Job finished."}</p>}
 {(stage>=2||!m.acceptance)&&<label>Start date<input type="date" disabled={stage>2} value={date} onChange={e=>setDate(e.target.value)}/></label>}
 {stage<=2&&(stage===2||!m.acceptance)&&<button className={action} disabled={!date||!valid} onClick={()=>move(3,"Money")}>Mark job finished</button>}
 {stage<2&&m.acceptance&&<button onClick={()=>open("Customer")}>View quote</button>}
 {stage>=3&&<button onClick={()=>open("Money")}>View balance</button>}</>}
 {tab==="Money"&&<><div className="qp-sum"><small>{stage<2?"Quoted":stage===5?"Paid in full":"Outstanding"}</small><h2>{gbp(balance)}</h2><p>Paid {gbp(total-balance)}</p></div>
 {stage>=2&&stage<4&&deposit>0&&!paid&&<button onClick={()=>pay(true)}>Record example deposit · {gbp(deposit)}</button>}
 {stage<3&&<button onClick={()=>open(stage<2&&m.acceptance?"Customer":"Diary")}>{stage<2&&m.acceptance?"View quote":"Open diary"}</button>}
 {stage===3&&m.invoice&&<button className={action} onClick={()=>move(4,"Customer")}>Preview invoice</button>}
 {(stage===4||stage===3&&!m.invoice)&&<button className={action} onClick={()=>move(5,"Money")}>Simulate final payment</button>}
 {stage===5&&m.review&&<button onClick={()=>show(true)}>Preview review request</button>}
 {review&&<p>Thanks for choosing {m.company}. Would you spare a minute to tell us how we did?</p>}</>}
 <small>Practice only. Nothing is sent, saved or charged.</small>
 </div></section>
}
