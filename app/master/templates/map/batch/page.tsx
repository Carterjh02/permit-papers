import BatchMappingClient from "./BatchMappingClient";
import RequestBatchClient from "./RequestBatchClient";
import "../../master-templates.css";

export default async function BatchMappingPage({searchParams}: {searchParams: Promise<{requestIds?: string}>}) {
  const {requestIds}=await searchParams;
  if (requestIds) {
    let ids: unknown;
    try { ids=JSON.parse(requestIds); } catch { ids=[]; }
    if (!Array.isArray(ids) || !ids.length || ids.length>20 || !ids.every(id=>typeof id==="string"&&/^[a-zA-Z0-9-]{1,80}$/.test(id))) return <p>Invalid selection. Return to Document Requests and select up to 20 documents.</p>;
    return <RequestBatchClient ids={[...new Set<string>(ids)]}/>;
  }
  return <BatchMappingClient />;
}
