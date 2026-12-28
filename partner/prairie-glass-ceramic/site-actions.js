// Page-local actions for Prairie Glass & Ceramic, built from kit/front-desk-kit/site-actions.js.
// Kept self-contained inside the partner folder so static hosting (Render) serves every import.
import { PartnerApp } from "./script.js";
export function createActions(desk) {
  return [
    {
      name: "get_site_state",
      description: "Read the real services with prices by size, hours, service area, bundle discount, what the site cannot do, the visitor's current selection with its estimate, the selection version and the latest request. Call it before answering about services or prices.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => desk.getState(),
    },
    {
      name: "set_selection",
      description: "Replace the visible selection and size, only when the visitor asks. Use ids from get_site_state. Reversible. Returns the new state with its version, or ok false with a reason. Does not request a booking.",
      effect: "write",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["services", "size"],
        properties: {
          services: { type: "array", items: { type: "string", enum: desk.catalogIds() }, minItems: 1, maxItems: 4 },
          size: { type: "string", enum: Object.keys(desk.getState().sizes) },
        },
      },
      execute: (args) => desk.setSelection(args.services, args.size),
    },
    {
      name: "request_booking",
      description: "Send a booking REQUEST for the current selection. First ask for the visitor's name, a date (YYYY-MM-DD) and a start time (HH:MM, 24h). In the same turn, call get_site_state first: this needs its current version. The browser asks the visitor to confirm.",
      effect: "irreversible",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["customerName", "date", "time", "expectedVersion"],
        properties: {
          customerName: { type: "string", minLength: 1, maxLength: 80 },
          date: { type: "string" }, time: { type: "string" },
          expectedVersion: { type: "integer", minimum: 0 },
        },
      },
      execute: (args) => desk.requestBooking(args),
    },
  ];
}

// The runtime calls registerActions(actions) with no desk (runtime/action-transport.js),
// so the desk comes from the page itself, as Site 1's site-actions.js uses App.page.
export function registerActions(actions, desk = PartnerApp.desk) {
  if (!desk) throw new Error("Prairie Glass & Ceramic desk is not ready.");
  for (const action of createActions(desk)) {
    actions.register({ ...action, availability: "local-only" });
  }
}
