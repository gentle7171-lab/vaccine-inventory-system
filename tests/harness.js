// 簡易測試骨架：把 index.html 的 script 載進 jsdom，supabase 用記憶體假資料
const {JSDOM}=require('jsdom');const fs=require('fs');
module.exports=function(DB, today){
  const html=fs.readFileSync(__dirname+"/../index.html",'utf8');
  const body=html.replace(/<script[\s\S]*?<\/script>/g,'');
  const dom=new JSDOM(body,{runScripts:'outside-only',pretendToBeVisual:true});
  const w=dom.window;
  Object.defineProperty(w.HTMLElement.prototype,'offsetParent',{get(){return this.style&&this.style.display==='none'?null:w.document.body}});
  function qb(t){let rows=(DB[t]||[]).slice();const f=[];let ord=[],rng=null,single=false,op='select',payload=null;
    const q={select(){return q},eq(k,v){f.push(r=>r[k]===v);return q},neq(k,v){f.push(r=>r[k]!==v);return q},in(k,v){f.push(r=>v.includes(r[k]));return q},gte(k,v){f.push(r=>r[k]>=v);return q},gt(k,v){f.push(r=>r[k]>v);return q},lte(k,v){f.push(r=>r[k]<=v);return q},lt(k,v){f.push(r=>r[k]<v);return q},
      not(){return q},or(){return q},is(){return q},ilike(){return q},like(){return q},limit(){return q},
      order(k,o){ord.push([k,!(o&&o.ascending===false)]);return q},range(a,b){rng=[a,b];return q},maybeSingle(){single=true;return q},single(){single=true;return q},
      insert(p){op='insert';payload=p;return q},upsert(p){op='upsert';payload=p;return q},update(p){op='update';payload=p;return q},delete(){op='delete';return q},
      url:{pathname:'/rest/v1/'+t,searchParams:new Map()},
      then(res,rej){try{
        if(op==='insert'||op==='upsert'){(DB[t]=DB[t]||[]).push(...[].concat(payload));return res({data:null,error:null})}
        let r=rows.filter(x=>f.every(g=>g(x)));
        if(op==='update'){r.forEach(x=>Object.assign(x,payload));return res({data:null,error:null})}
        if(op==='delete'){DB[t]=(DB[t]||[]).filter(x=>!r.includes(x));return res({data:null,error:null})}
        ord.slice().reverse().forEach(([k,a])=>r.sort((x,y)=>(x[k]>y[k]?1:x[k]<y[k]?-1:0)*(a?1:-1)));
        if(rng) r=r.slice(rng[0],rng[1]+1);
        res({data:single?(r[0]||null):r,error:null})}catch(e){rej(e)}}};
    q.url.searchParams.get=()=>'';return q}
  w.supabase={createClient:()=>({from:qb,auth:{getSession:async()=>({data:{}})},storage:{from:()=>({})},rpc:async()=>({data:null})})};
  w.XLSX={utils:{}};w.JSZip=function(){};w.alert=()=>{};w.confirm=()=>true;w.scrollTo=()=>{};
  const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]).join('\n');
  w.eval(scripts+`\n;window.__ev=c=>eval(c);me={emp_id:'A',name:'測試',role:'admin'};todayStr=()=>'${today}';`);
  return w;
};
