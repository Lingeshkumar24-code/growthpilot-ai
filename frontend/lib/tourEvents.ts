export const START_TOUR_EVENT = "growthpilot:start-tour";

/** Asks the app-wide tour host to start. Lets any header button start the tour without a floating overlay. */
export function requestTour(): void {
  window.dispatchEvent(new Event(START_TOUR_EVENT));
}
