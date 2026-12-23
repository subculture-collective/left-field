export const CONTACT_EMAIL = "info@subcult.tv";

/** A mail link whose subject names the seat the report is about. */
export function ReportByEmail({ seat }: { seat?: string }) {
  const subject = seat ? `Left Field correction: ${seat}` : "Left Field correction";
  return <a href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}`}>{CONTACT_EMAIL}</a>;
}
