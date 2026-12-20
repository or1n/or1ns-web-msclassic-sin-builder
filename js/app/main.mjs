// Sin Builder: one app. Sections: Build, Budget plan, Items & prices, Scroll routes, Stars, Market, Sources & data.
import { loading } from "../../../../../shared/js/loading.mjs";
import { main, status } from "./state.mjs";

main().catch((e) => { loading.done(); console.error(e); status("Error: " + e.message); });
