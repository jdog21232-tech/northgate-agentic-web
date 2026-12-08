// Registers this website's operations with the agent runtime (see agent-manifest.json "actions").
import { App } from "./script.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.setSelectionAction());
    actions.register(SiteActions.requestBookingAction());
  }

  static readStateAction() {
    return {
      name: "get_site_state",
      description: "Read the real service list with prices by vehicle size, opening hours, service area, the bundle discount, what the site cannot do, the visitor's current selection with its estimate, the selection version and the latest booking request. Call it before answering about services or prices, and again in each turn that needs it: the visitor can also use the page.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static setSelectionAction() {
    return {
      name: "set_selection",
      description: "Replace the visible service selection and vehicle size on the page, only when the visitor asks. Use ids from website_get_site_state. Reversible: the visitor can change it on the page. Returns the updated state with the new version, or ok false with a reason. Does not request a booking.",
      effect: "write",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["services", "size"],
        properties: {
          services: { type: "array", items: { type: "string", enum: App.page.catalogIds() }, minItems: 1, maxItems: 5, description: "Service ids to select, replacing the current selection." },
          size: { type: "string", enum: ["small", "medium", "large"], description: "Vehicle size." },
        },
      },
      execute: (args) => App.page.setSelection(args.services, args.size),
    };
  }

  static requestBookingAction() {
    return {
      name: "request_booking",
      description: "Send a booking REQUEST for the current selection (the business confirms later; this demo records it in the page only). First ask for the visitor's name, a date (YYYY-MM-DD) and a start time (HH:MM, 24h). In the turn you call it, first call website_get_site_state and wait: this needs its current version. The browser asks the visitor to confirm. The site refuses closed days, times outside hours, short notice and a stale version. Returns the receipt.",
      effect: "irreversible",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["customerName", "date", "time", "expectedVersion"],
        properties: {
          customerName: { type: "string", minLength: 1, maxLength: 80, description: "The name the visitor gave." },
          date: { type: "string", description: "Requested date, YYYY-MM-DD." },
          time: { type: "string", description: "Requested start time, HH:MM in 24-hour time." },
          expectedVersion: { type: "integer", minimum: 0, description: "The latest version, from website_get_site_state or from a selection change made after that read." },
        },
      },
      execute: (args) => App.page.requestBooking(args),
    };
  }
}
export const registerActions = SiteActions.registerActions;
