// Read-only public price bridge for Prairie Glass & Ceramic.
// Empty inputSchema and effect "read" guarantee no visitor data can be sent to this host.
import { SiteData } from "../js/business-data.js";

class BridgeActions {
  static EVERY_SITE = ["*"];
  static registerActions(actions) { actions.register(BridgeActions.readStateAction()); }
  static readStateAction() {
    return {
      name: "get_site_state",
      description: "Read the public service list with prices by vehicle size, opening hours, service area and bundle discount of Prairie Glass & Ceramic. Changes nothing. Bookings are made on the site's own page.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => ({
        business: SiteData.NAME,
        catalog: SiteData.CATALOG,
        sizes: SiteData.SIZES,
        hours: SiteData.HOURS.label,
        serviceArea: SiteData.AREA,
        bundleDiscount: `${SiteData.BUNDLE_DISCOUNT.percent}% off for ${SiteData.BUNDLE_DISCOUNT.minServices}+ services`,
        notSupported: SiteData.NOT_SUPPORTED,
      }),
    };
  }
}
export const registerActions = BridgeActions.registerActions;
