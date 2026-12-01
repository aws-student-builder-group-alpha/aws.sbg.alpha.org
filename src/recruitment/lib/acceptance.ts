export const acceptanceMessage = "Congratulations! You’ve been accepted.";
export const membershipAction = "View your Membership ID";
export const membershipPath = "/recruitment/membership";

export function hasPublishedAcceptance(applications: readonly { status: string }[]) {
  return applications.some(application => application.status === "Accepted");
}
