/**
 * Shared vocabulary: contributor perspectives, story topics and writing prompts.
 * Keep CONTRIBUTOR_TYPE_IDS in sync with firestore.rules.
 */

export const CONTRIBUTOR_TYPES = [
  { id: "warrior", label: "Sickle Cell Warrior", plural: "Sickle Cell Warriors", firstPerson: "I live with sickle cell" },
  { id: "parent", label: "Parent or Guardian", plural: "Parents and Guardians", firstPerson: "I'm a parent or guardian" },
  { id: "caregiver", label: "Caregiver", plural: "Caregivers", firstPerson: "I care for someone with sickle cell" },
  { id: "family", label: "Family Member", plural: "Family Members", firstPerson: "I'm a family member" },
  { id: "friend-partner", label: "Friend or Partner", plural: "Friends and Partners", firstPerson: "I'm a friend or partner" },
  { id: "classmate-teacher", label: "Classmate or Teacher", plural: "Classmates and Teachers", firstPerson: "I'm a classmate or teacher" },
  { id: "healthcare", label: "Healthcare Professional", plural: "Healthcare Professionals", firstPerson: "I work in healthcare" },
  { id: "advocate", label: "Advocate", plural: "Advocates", firstPerson: "I'm an advocate" },
  { id: "other", label: "Other Perspective", plural: "Other Perspectives", firstPerson: "Something else" },
] as const;

export type ContributorTypeId = (typeof CONTRIBUTOR_TYPES)[number]["id"];

export const CONTRIBUTOR_TYPE_IDS = CONTRIBUTOR_TYPES.map((t) => t.id) as ContributorTypeId[];

/** Stories written before contributor types existed used one of three categories. */
const LEGACY_CATEGORY_TO_TYPE: Record<string, ContributorTypeId> = {
  Patient: "warrior",
  Caregiver: "caregiver",
  Observer: "other",
};

/** The legacy category that maps to a contributor type, for querying older stories. */
export function legacyCategoryFor(type: ContributorTypeId): string | null {
  return Object.entries(LEGACY_CATEGORY_TO_TYPE).find(([, t]) => t === type)?.[0] ?? null;
}

export function contributorTypeOf(data: { contributorType?: string | null; category?: string | null }): ContributorTypeId {
  if (data.contributorType && (CONTRIBUTOR_TYPE_IDS as string[]).includes(data.contributorType)) {
    return data.contributorType as ContributorTypeId;
  }
  return LEGACY_CATEGORY_TO_TYPE[data.category ?? ""] ?? "other";
}

export function contributorLabel(id: string): string {
  return CONTRIBUTOR_TYPES.find((t) => t.id === id)?.label ?? "Other Perspective";
}

export interface Topic {
  id: string;
  name: string;
  description: string;
  order: number;
  active: boolean;
}

/** Starting set an admin can add with one click; editable afterwards. */
export const SUGGESTED_TOPICS: Omit<Topic, "active">[] = [
  { id: "living-with-sickle-cell", name: "Living with Sickle Cell", description: "Everyday life, routines and what it's really like.", order: 1 },
  { id: "childhood-growing-up", name: "Childhood and Growing Up", description: "Early memories, school years and growing up with sickle cell.", order: 2 },
  { id: "hospital-experiences", name: "Hospital Experiences", description: "Crises, admissions, emergency rooms and care.", order: 3 },
  { id: "education-school", name: "Education and School Life", description: "Classrooms, exams, missed days and understanding teachers.", order: 4 },
  { id: "relationships-family", name: "Relationships and Family", description: "Partners, friendships, family and being understood.", order: 5 },
  { id: "mental-emotional-wellbeing", name: "Mental and Emotional Wellbeing", description: "The emotional side: stress, fear, hope and healing.", order: 6 },
  { id: "parenting-caregiving", name: "Parenting and Caregiving", description: "Raising and caring for someone with sickle cell.", order: 7 },
  { id: "career-workplace", name: "Career and Workplace Experiences", description: "Work, ambition, employers and adjustments.", order: 8 },
  { id: "awareness-advocacy", name: "Awareness and Advocacy", description: "Speaking up, raising awareness and changing minds.", order: 9 },
  { id: "personal-achievements", name: "Personal Achievements", description: "Milestones and moments worth celebrating.", order: 10 },
  { id: "life-beyond-diagnosis", name: "Life Beyond the Diagnosis", description: "Dreams, identity and everything that isn't sickle cell.", order: 11 },
];

export const TOPIC_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Optional prompts offered while writing. Contributors can ignore them entirely. */
export const GUIDED_PROMPTS = [
  "How did the experience begin?",
  "What happened?",
  "How did it affect you?",
  "What did you learn?",
  "What would you like others to take away from your experience?",
];

const WORDS_PER_MINUTE = 200;

export function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export function readingMinutes(text: string): number {
  return Math.max(1, Math.round(countWords(text) / WORDS_PER_MINUTE));
}
