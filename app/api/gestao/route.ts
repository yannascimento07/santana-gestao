import {env} from 'cloudflare:workers'
import {getChatGPTUser} from '../../chatgpt-auth'
import {handle} from '../../../lib/service.mjs'
export const dynamic='force-dynamic'
export async function POST(req: Request){
 return handle(req,env.DB,await getChatGPTUser(),(env as Cloudflare.Env & {SANTANA_OWNER?:string}).SANTANA_OWNER)
}
