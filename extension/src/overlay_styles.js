import { BASE_CSS } from "./overlay_css_base.js";
import { APPROVAL_CSS } from "./overlay_css_approval.js";
import { DRAWER_CSS } from "./overlay_css_drawer.js";
import { ISLAND_CSS } from "./overlay_css_island.js";
import { EXTRAS_CSS } from "./overlay_css_extras.js";

// Preserve cascade order and Shadow DOM isolation.
export const OVERLAY_CSS = "\n" + BASE_CSS + APPROVAL_CSS + DRAWER_CSS + ISLAND_CSS + EXTRAS_CSS;
