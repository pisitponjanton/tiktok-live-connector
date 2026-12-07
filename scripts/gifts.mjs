import fs from "node:fs";
import {initCatalog,listCatalog,saveCatalog,summary} from "../src/gifts/catalog.mjs";
try {
  initCatalog();
  const [cmd,arg]=process.argv.slice(2);
  let result;
  switch(cmd){
    case "list": result=listCatalog();break;
    case "search": if(!arg)throw Error("Expected gift ID or name");result=listCatalog().filter(g=>String(g.id)===arg||g.name.toLowerCase().includes(arg.toLowerCase()));break;
    case "summary": result=summary();break;
    case "import": if(!arg)throw Error("Expected catalog JSON path");{const j=JSON.parse(fs.readFileSync(arg,"utf8"));result=saveCatalog(j.data?.gifts??j.gifts??j);}break;
    default:throw Error("Expected list, search, summary or import");
  }
  console.log(JSON.stringify(result,null,2));
} catch(e){console.error(e.message);process.exitCode=1;}
