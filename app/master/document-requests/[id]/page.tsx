import "../../templates/master-templates.css";
import RequestMappingClient from "./RequestMappingClient";
export default async function RequestPage({params}: {params: Promise<{id: string}>}) { const {id}=await params; return <RequestMappingClient id={id}/>; }
