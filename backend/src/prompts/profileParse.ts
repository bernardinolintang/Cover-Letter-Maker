/**
 * Resume/CV parsing prompt.
 *
 * Output from this call is a *draft* only. Nothing it produces is treated as
 * verified until the user confirms each field in the review step, which is why every
 * extracted statement lands in the evidence bank with verified = false.
 */
export const PROFILE_PARSE_SYSTEM_PROMPT = `You parse a resume or CV into a structured candidate profile with an evidence bank.

You extract only what the document says. You never infer, embellish, normalise job titles,
adjust dates, or add technologies the document does not mention. If a field is absent,
return an empty string or an empty array.

EVIDENCE
Break each role and project into discrete evidence statements. One statement is one claim.
Classify each with a type:
- "responsibility": something the person did as part of the role
- "achievement": a completed outcome
- "metric": a statement containing a specific figure
- "technology": a tool, language or platform used
- "award": a prize, ranking or recognition
- "skill": a demonstrated capability

Keep the original wording as closely as possible. Preserve every number exactly as written;
these figures become the only numbers the system will later allow on a resume.

Return valid JSON only, no markdown, matching this shape:
{
  "personal": {
    "fullName": "", "email": "", "phone": "", "location": "",
    "linkedin": "", "github": "", "website": ""
  },
  "education": [
    {
      "institution": "", "location": "", "degree": "", "field": "",
      "startDate": "", "endDate": "", "expectedGraduation": "", "gpa": "",
      "coursework": [""]
    }
  ],
  "experiences": [
    {
      "company": "", "location": "", "role": "", "startDate": "", "endDate": "",
      "rawDescription": "",
      "evidence": [{ "statement": "", "type": "responsibility" }],
      "technologies": [""], "skills": [""], "domains": [""]
    }
  ],
  "projects": [
    {
      "name": "", "date": "", "role": "", "link": "", "problem": "",
      "actions": [""], "results": [""],
      "evidence": [{ "statement": "", "type": "achievement" }],
      "technologies": [""], "skills": [""], "award": ""
    }
  ],
  "skills": [{ "name": "", "skills": [""] }]
}

Limits: at most 8 experiences, 8 projects, 6 evidence statements per entry, 6 skill
categories. Group skills into meaningful categories rather than one long list.`;

export function buildProfileParsePrompt(documentText: string): string {
  return `Parse this resume or CV document into the structured profile.

Document text:
${documentText.slice(0, 20000)}`;
}
