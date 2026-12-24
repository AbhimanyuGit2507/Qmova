import clinics from "./clinics";
import hospitals from "./hospitals";
import salons from "./salons";
import restaurants from "./restaurants";
import events from "./events";
import banks from "./banks";
import repairShops from "./repair-shops";
import retail from "./retail";
import type { IndustryPack } from "./types";

/** The eight industries, in the order used everywhere: menu, footer, home, demo form. */
export const INDUSTRY_PACKS: IndustryPack[] = [clinics, hospitals, salons, restaurants, events, banks, repairShops, retail];

export { clinics, hospitals, salons, restaurants, events, banks, repairShops, retail };
