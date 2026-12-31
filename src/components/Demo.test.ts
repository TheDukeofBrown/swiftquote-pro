import { describe, expect, it } from "vitest";
import { examples, sums } from "./Demo";
describe("Practice prices",()=>{
 it("works in pennies and splits the VAT-inclusive figure",()=>{
   expect(sums([{title:"Tiles",qty:3,price:18.5},{title:"Lead",qty:3,price:6.25},{title:"Transport",qty:1,price:12}],true,20))
     .toEqual({net:8625,tax:1725,total:10350,deposit:2070});
   expect(sums([{title:"Labour",qty:1.5,price:25.25}],false,0))
     .toEqual({net:3788,tax:0,total:3788,deposit:0});
 });
 it("offers six distinct preset jobs without account or delivery information",()=>{
   expect(new Set(examples.map(x=>x.id)).size).toBe(6);
   for(const x of examples){
    expect(Object.keys(x).sort()).toEqual(["company","id","items","job","trade"]);
    expect(sums(x.items,true,20).total).toBeGreaterThan(0);
   }
 });
});
