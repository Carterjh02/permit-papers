import {supabaseServer} from "@/lib/supabaseServer";
import {cleanStoragePath} from "@/lib/documents/templateStorage";
export function verifyImage(bytes:Buffer,mime:string,max=4*1024*1024) {
  if (!bytes.length || bytes.length>max) throw new Error("Image is too large or empty.");
  const png=bytes.length>=8 && bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  const jpeg=bytes.length>=3 && bytes[0]===255 && bytes[1]===216 && bytes[2]===255;
  const webp=bytes.length>=12 && bytes.toString("ascii",0,4)==="RIFF" && bytes.toString("ascii",8,12)==="WEBP";
  if (!((mime==="image/png"&&png)||(mime==="image/jpeg"&&jpeg)||(mime==="image/webp"&&webp))) throw new Error("Choose a genuine PNG, JPEG or WebP image.");
}
export async function listObjects(bucket:string,prefix:string):Promise<string[]> {
  cleanStoragePath(prefix);
  const result:string[]=[];
  for(let offset=0;;offset+=100) {
    const {data,error}=await supabaseServer.storage.from(bucket).list(prefix,{limit:100,offset,sortBy:{column:"name",order:"asc"}});
    if(error)throw new Error("Storage listing failed. Retry cleanup.");
    for(const item of data??[]) {
      const path=cleanStoragePath(prefix+"/"+item.name);
      if(item.id==null&&item.metadata==null)result.push(...await listObjects(bucket,path));
      else result.push(path);
    }
    if(!data||data.length<100) break;
  }
  return result;
}
export async function removeObjects(bucket:string,prefix:string) {
  const paths=await listObjects(bucket,prefix);
  for(let i=0;i<paths.length;i+=100) {
    const {error}=await supabaseServer.storage.from(bucket).remove(paths.slice(i,i+100));
    if(error)throw new Error("Storage deletion was incomplete. Retry before deleting the job record.");
  }
  if((await listObjects(bucket,prefix)).length) throw new Error("Some storage objects remain. Retry cleanup.");
}
