/** Content grounded in the official MemCurrent research, official research and the deployed app. */
export const RESEARCH_URL = 'https://www.databricks.com/blog/memcurrent-designing-persistent-memory-production-agents';
export const PRODUCT_URL = 'https://www.databricks.com/blog/introducing-agent-memory-databricks';
export const MEMORY_URL = 'https://docs.databricks.com/aws/en/agents/agent-memory/managed-memory';
export type SlideId = 'cover' | 'problem' | 'architecture' | 'demo';
export interface SlideContent {
  id: SlideId; label: string; section: string; kicker: string; title: string; dark?: boolean;
  notes: string; sources: { label: string; href: string }[];
}
export const SLIDES: SlideContent[] = [
  { id:'cover', label:'MemCurrent', section:'Context', kicker:'Agent memory on Databricks', title:'MemCurrent', dark:true,
    notes:'MemCurrent is the persistent memory architecture from Databricks Research. It powers Agent Memory, currently in Beta, and memory in Genie. This deck follows the published architecture and connects it to the shopper application.',
    sources:[{label:'Research overview',href:RESEARCH_URL},{label:'Agent Memory announcement',href:PRODUCT_URL}] },
  { id:'problem', label:'Why memory matters', section:'Context', kicker:'The problem', title:'Useful context should carry forward',
    notes:'Enterprise agents often repeat discovery: finding tables, interpreting acronyms, learning joins and applying team definitions. Memory can retain preferences, corrections and successful workflows. The examples on this slide describe potential uses, not measured outcomes in the shopper demo.',
    sources:[{label:'The cost of stateless agents',href:PRODUCT_URL}] },
  { id:'architecture', label:'Two stores, three paths', section:'Architecture', kicker:'MemCurrent architecture', title:'Two memory stores, three ways to use them',
    notes:'Episodic memory is the full history of a session: messages, tool calls and results in order. Derived memory keeps reusable knowledge, such as facts, preferences and workflows, for future sessions. Tools can save it directly, and offline dreaming can distil it from session history. Search and fetch span both stores; add, update and delete change derived memory. This is the conceptual MemCurrent research architecture. Plugins log session steps and load a memory.md index. Agent Memory provides managed session and memory stores on Lakebase, plus a serverless memory pipeline. The conceptual index does not imply a literal file in every current managed API or framework.',
    sources:[{label:'MemCurrent architecture',href:RESEARCH_URL},{label:'Managed agent memory',href:MEMORY_URL}] },
  { id:'demo', label:'Try the assistant', section:'Live demo', kicker:'From architecture to conversation', title:'See memory carry into the next conversation',
    notes:'Follow three chats: Maya shares her car-cover details, returns after coffee in a new chat, then comes back later for home insurance. Inspect which saved details the assistant recalls. The main chat header includes the model picker. The conversation shows tool calls, memory reads and writes; the context panel links to workspace resources. Demo shoppers, products and prices are synthetic. The assistant is not a quote service.',
    sources:[{label:'Agent Memory documentation',href:MEMORY_URL}] },
];
export const PROBLEM = {
  without:['Rediscovers tables, joins and metric definitions','Repeats mistakes that users already corrected','Spends tokens and tool calls rebuilding context'],
  withMemory:['Carries forward preferences and corrections','Reuses definitions and workflows that worked','Distils useful lessons from session history'],
};
export const DEMO = [
  {title:'Meet Maya',body:'Share car-cover details and watch what the assistant saves.'},
  {title:'After coffee, a new chat',body:'Return for car insurance with memory on.'},
  {title:'Home insurance, later',body:'Start another chat and reuse any saved details.'},
];
