export async function onRequest({request,env}) {
 const json=(data,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
 try{
 if(request.method!=="POST")return json({error:"Method not allowed"},405);
 if(request.headers.get("Origin")!==new URL(request.url).origin)return json({error:"Invalid origin"},403);
 if(!env.DB)return json({error:"Database unavailable"},503);
 const {action,playerId,name,token}=await request.json();
 if(typeof playerId!=="string"||!/^[a-zA-Z0-9_-]{16,80}$/.test(playerId))return json({error:"Invalid player"},400);
 await env.DB.batch([env.DB.prepare("CREATE TABLE IF NOT EXISTS office_leagues (token TEXT PRIMARY KEY,name TEXT NOT NULL,owner TEXT NOT NULL)"),env.DB.prepare("CREATE TABLE IF NOT EXISTS office_members (token TEXT NOT NULL,player_id TEXT NOT NULL,PRIMARY KEY(token,player_id))")]);
 let code=token;
 if(action==="create"){
 if(typeof name!=="string"||name.trim().length<2||name.trim().length>40)return json({error:"Use a league name of 2–40 characters"},400);
 code=crypto.randomUUID().replaceAll("-","");
 await env.DB.batch([env.DB.prepare("INSERT INTO office_leagues VALUES(?,?,?)").bind(code,name.trim(),playerId),env.DB.prepare("INSERT INTO office_members VALUES(?,?)").bind(code,playerId)]);
 }else{
 if(typeof code!=="string"||!/^[a-f0-9]{32}$/.test(code))return json({error:"Invalid invitation"},400);
 const league=await env.DB.prepare("SELECT token FROM office_leagues WHERE token=?").bind(code).first();
 if(!league)return json({error:"League not found"},404);
 if(action==="join")await env.DB.prepare("INSERT OR IGNORE INTO office_members VALUES(?,?)").bind(code,playerId).run();
 else if(action!=="view")return json({error:"Invalid action"},400);
 }
 const member=await env.DB.prepare("SELECT player_id FROM office_members WHERE token=? AND player_id=?").bind(code,playerId).first();
 if(!member)return json({error:"Join this league first"},403);
 const day=new Date().toISOString().slice(0,10);
 const [league,count,scores]=await env.DB.batch([env.DB.prepare("SELECT name FROM office_leagues WHERE token=?").bind(code),env.DB.prepare("SELECT COUNT(*) AS total FROM office_members WHERE token=?").bind(code),env.DB.prepare("SELECT s.username,s.distance FROM scores s JOIN office_members m ON m.player_id=s.player_id WHERE m.token=? AND s.day=? ORDER BY s.distance,s.created_at,s.player_id LIMIT 100").bind(code,day)]);
 return json({token:code,name:league.results[0].name,memberCount:count.results[0].total,scores:scores.results,day});
 }catch(e){return json({error:"Office leagues temporarily unavailable"},500)}
}