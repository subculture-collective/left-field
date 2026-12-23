import { fmtDate } from "@/components/presentational";
import { STATE_RESEARCH_CHECKED_ON, stateResearchFor, voterListFacts, type VoterListFact } from "@/lib/state-research";

/** Who may get a state's voter list and on what terms, with what was only read about kept apart. */
const Facts = ({ facts }: { facts: readonly VoterListFact[] }) => <dl className="voter-list">{facts.map(({ label, text }) => <div key={label}><dt>{label}</dt><dd>{text}</dd></div>)}</dl>;

export function VoterList({ stateCode, stateName }: { stateCode: string; stateName: string }) {
  const research = stateResearchFor(stateCode);
  if (!research) return <p className="seat-gap">{stateName}’s rules for its voter list are not collected here. Its elections office will have them.</p>;
  const { voterList, gaps } = research, { confirmed, unconfirmed } = voterListFacts(voterList);
  return (
    <>
      {confirmed.length > 0 ? <Facts facts={confirmed} /> : <p className="seat-gap">The state’s own pages did not confirm who may get the list or on what terms. Ask the elections office before planning around it.</p>}
      <p><a href={voterList.url}>{confirmed.length > 0 ? "The state’s page or form" : "Where the rule should be"}</a>{voterList.authority ? ` (${voterList.authority.replace(/ \(.*\)$/, "")})` : ""}</p>
      {(unconfirmed.length > 0 || gaps.length > 0) && (
        <details className="voter-list-gaps">
          <summary>What is not confirmed</summary>
          {unconfirmed.length > 0 && <><p>Read in a summary, and not on a page of the state’s:</p><Facts facts={unconfirmed} /></>}
          {gaps.length > 0 && <ul>{gaps.map((gap) => <li key={gap}>{gap}</li>)}</ul>}
        </details>
      )}
      <p className="seat-note">Checked {fmtDate(STATE_RESEARCH_CHECKED_ON)}. This describes the rule and is not legal advice. Using a voter list for a purpose the state forbids can be a crime. Left Field holds no voter records.</p>
    </>
  );
}
