"use client";

import { requestTour } from "@/lib/tourEvents";

/** Header button that starts the guided tour. It sits in the normal page flow, so it never covers content. */
export function TourLaunchButton() {
  return <button onClick={requestTour}>Guided tour</button>;
}
