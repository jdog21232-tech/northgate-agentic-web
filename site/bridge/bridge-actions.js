// The read this site shares with other agent sites (public facts only, so any caller may use it).
// No page, no cart, no visitor data, no writes.
import { SiteData } from "../js/site-data.js";

class BridgeActions {
  static EVERY_SITE = ["*"];
  static registerActions(actions) { actions.register(BridgeActions.readStateAction()); }
  static readStateAction() {
    return {
      name: "get_site_state",
      description: "Read the service list with prices by vehicle size, opening hours, service area and bundle discount of Northgate Mobile Detailing. Changes nothing. Bookings are made on the site's own page.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => ({ business: SiteData.NAME, catalog: SiteData.CATALOG, hours: SiteData.HOURS.label, serviceArea: SiteData.AREA,
        bundleDiscount: `${SiteData.BUNDLE_DISCOUNT.percent}% off for ${SiteData.BUNDLE_DISCOUNT.minServices}+ services`, notSupported: SiteData.NOT_SUPPORTED }),
    };
  }
}
export const registerActions = BridgeActions.registerActions;
