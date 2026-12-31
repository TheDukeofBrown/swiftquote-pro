import {useEffect,useState} from "react";
import {Demo, examples,type DemoModel} from "../components/Demo";

function PrivateDemo(){
 const [sample,show]=useState<DemoModel|null>();
 useEffect(()=>{
  const k=window.location.hash.slice(1);
  if(!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(k)){show(null);return}
  const controller=new AbortController();
  async function refresh(){
   try{
    const response=await fetch("https://owwgnrkhtlsepbrftkeh.supabase.co/rest/v1/rpc/trades_view",{
     method:"POST",cache:"no-store",referrerPolicy:"no-referrer",signal:controller.signal,
     headers:{"Content-Type":"application/json",apikey:"sb_publishable_t1QwpyGj4hnTm1ctTZU70A_EDPATlVb"},body:JSON.stringify({k})
    });
    const data=response.ok?await response.json():null;
    if(!controller.signal.aborted)show(data?.mode==="quoteproper"&&Array.isArray(data.items)?data:null);
   }catch{if(!controller.signal.aborted)show(null)}
  }
  const changed=()=>location.reload();
  const visible=()=>{if(!document.hidden)void refresh()};
  window.addEventListener("hashchange",changed);
  document.addEventListener("visibilitychange",visible);
  void refresh();
  return ()=>{controller.abort();window.removeEventListener("hashchange",changed);document.removeEventListener("visibilitychange",visible)}
 },[]);
 return sample?<Demo model={sample}/>:<p role="status">{sample===undefined?"Opening your private demo…":"This demo is unavailable. Use the full link from your email or contact hello@buildstax.com."}</p>;
}
function PublicDemo(){
 const [id,choose]=useState(new URLSearchParams(location.search).get("trade")||"roofer");
 const selected=examples.find(x=>x.id===id)??examples[0]!;
 return <>
 <h1 className="text-3xl font-bold tracking-tight">Try a job from quote to payment.</h1>
 <p className="my-3">Choose a trade, edit the example prices and see what your customer gets. No account needed.</p>
 <label className="block mb-5 font-semibold">Choose your trade
 <select className="block mt-1 w-full p-3 rounded-lg bg-white border border-gray-300" value={selected.id} onChange={e=>choose(e.target.value)}>
 {examples.map(x=><option key={x.id} value={x.id}>{x.trade}</option>)}</select></label>
 <Demo key={selected.id} model={{...selected,logo:"",colour:"#ffd400",vat:true,acceptance:true,invoice:true,review:true,deposit:20}}/>
 <div className="mt-6 flex flex-wrap gap-4 items-center"><a className="rounded-lg bg-black text-white px-5 py-3 font-bold" href="/auth?tab=signup">Start your free trial →</a><a className="underline" href="https://buildstax.com/trades">Ask BuildStax for a tailored sample</a></div>
 </>;
}
export default function Practice(){
 const personal=location.pathname.replace(/\/$/,"")==="/private-demo"||!!location.hash;
 useEffect(()=>{document.title=personal?"Private demo | QuoteProper":"Try a job | QuoteProper";
 const robots=document.createElement("meta");robots.name="robots";robots.content="noindex,nofollow,noarchive";document.head.append(robots);
 return ()=>robots.remove()},[personal]);
 return <main style={{background:"#f4f4f0",minHeight:"100vh",color:"#16171b"}}>
 <header style={{background:"#131418",padding:"18px 20px",color:"white",fontWeight:800,fontSize:22}}><a href="/" referrerPolicy="no-referrer">Quote<span style={{color:"#ffd400"}}>Proper</span></a></header>
 <div className="mx-auto max-w-4xl px-3 py-6">{personal?<PrivateDemo/>:<PublicDemo/>}</div>
 </main>
}
