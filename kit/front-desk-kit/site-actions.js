// STEP 3 of the kit: hand the assistant exactly three tools, one per effect level.
//   read         -> get_site_state   (real data only)
//   write        -> set_selection    (reversible; the visitor sees it change on the page)
//   irreversible -> request_booking  (needs the latest version; the runtime shows a confirmation dialog first)
// Register them with an Open Agentic Web runtime's action registry: actions.register(...).
export function frontDeskActions(desk) {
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
          services: { type: "array", items: { type: "string", enum: desk.catalogIds() }, minItems: 1, maxItems: 5 },
          size: { type: "string", enum: Object.keys(desk.getState().sizes) },
        },
      },
      execute: (args) => desk.setSelection(args.services, args.size),
    },
    {
      name: "request_booking",
      description: "Send a booking REQUEST for the current selection. First ask for the visitor's name, a date (YYYY-MM-DD) and a start time (HH:MM, 24h). In the same turn, call get_site_state first: this needs its current version. The browser asks the visitor to confirm. The site refuses closed days, times outside hours, short notice and a stale version.",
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
