export async function onRequest({request,env,params}) {
 const day=new Date().toISOString().slice(0,10);
 const json=(data,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
 try {
 const route=params.route, url=new URL(request.url);
 if(!env.DB)return json({error:"Database binding missing"},503);
 let id=url.searchParams.get("playerId")||"", accepted;
 if(route==="score" && request.method==="POST"){
 if(request.headers.get("Origin")!==url.origin)return json({error:"Invalid origin"},403);
 const b=await request.json();id=b.playerId;
 if(typeof id!=="string"||!/^[a-zA-Z0-9_-]{16,80}$/.test(id)||typeof b.username!=="string"||!/^[a-zA-Z0-9 _-]{2,20}$/.test(b.username)||typeof b.distance!=="number"||!Number.isFinite(b.distance)||b.distance<0||b.distance>2000||b.day!==day)return json({error:"Invalid score"},400);
 const r=await env.DB.prepare("INSERT OR IGNORE INTO scores(day,player_id,username,distance) VALUES(?,?,?,?)").bind(day,id,b.username,Math.round(b.distance*10)/10).run();accepted=r.meta.changes>0;
 }else if(route!=="leaderboard"||request.method!=="GET")return json({error:"Not found"},404);
 const [top,count,personal]=await env.DB.batch([
 env.DB.prepare("SELECT username,distance FROM scores WHERE day=? ORDER BY distance,created_at,player_id LIMIT 5").bind(day),
 env.DB.prepare("SELECT COUNT(*) AS total FROM scores WHERE day=?").bind(day),
 env.DB.prepare("SELECT username,distance,rank FROM (SELECT player_id,username,distance,ROW_NUMBER() OVER (ORDER BY distance,created_at,player_id) AS rank FROM scores WHERE day=?) WHERE player_id=?").bind(day,id)
 ]);
 let streak=null;
 if(/^[a-zA-Z0-9_-]{16,80}$/.test(id)){try{const history=await env.DB.prepare("SELECT day FROM scores WHERE player_id=? ORDER BY day DESC").bind(id).all();const days=new Set(history.results.map(x=>x.day));let cursor=Date.parse(day+"T00:00:00Z");if(!days.has(day))cursor-=86400000;streak=0;while(days.has(new Date(cursor).toISOString().slice(0,10))){streak++;cursor-=86400000}}catch(e){streak=null}}
 return json({streak,day,totalPlayers:count.results[0].total,leaderboard:top.results,personal:personal.results[0]||null,accepted});
 }catch(e){return json({error:"Leaderboard service unavailable"},500)}
}