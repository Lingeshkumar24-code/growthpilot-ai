export type TourStep = {
  route: string;
  selector: string;
  title: string;
  caption: string;
};

/** Each selector points at a real element marked with data-tour. Nothing is highlighted by position or class. */
export const TOUR_STEPS: TourStep[] = [
  {
    route: "/dashboard",
    selector: '[data-tour="pipeline"]',
    title: "Your pipeline",
    caption: "Leads move through seven stages. Drag a card to another column when a deal moves forward.",
  },
  {
    route: "/dashboard",
    selector: '[data-tour="add-lead"]',
    title: "Add a lead",
    caption: "Add a lead by hand. Fill in one or more scoring factors and GrowthPilot calculates a score and explains it.",
  },
  {
    route: "/analytics",
    selector: '[data-tour="analytics-metrics"]',
    title: "Analytics",
    caption: "These numbers come from your saved records. Conversion is won divided by won plus lost, and stays blank until one of them exists.",
  },
  {
    route: "/outreach",
    selector: '[data-tour="outreach-drafts"]',
    title: "Follow-up approval",
    caption: "A follow-up needs approval from a different team member before it can be sent. Sending only records the send in a mock transport. No email leaves the app.",
  },
  {
    route: "/team",
    selector: '[data-tour="team-members"]',
    title: "Team and roles",
    caption: "Invite colleagues and choose what each role can see and change. Owners and admins manage the team.",
  },
];
