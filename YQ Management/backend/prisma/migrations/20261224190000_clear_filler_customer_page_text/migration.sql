-- Sign-up used to fill in customer page text nobody wrote. Clearing it brings
-- back the built-in text, which follows the customer's language.

-- 1. The owner's sign-in email was copied into public page settings.
UPDATE "Tenant"
SET "customerExperience" = "customerExperience" #- '{portal,supportContact}' #- '{pwa,promptMessage}'
WHERE jsonb_typeof("customerExperience") = 'object';

-- 2. The filler welcome lines, only where they were never edited.
UPDATE "Tenant"
SET "customerExperience" = "customerExperience" #- '{portal,welcomeTitle}'
WHERE "customerExperience" #>> '{portal,welcomeTitle}' = 'Welcome to ' || "name";

UPDATE "Tenant"
SET "customerExperience" = "customerExperience" #- '{portal,welcomeMessage}'
WHERE "customerExperience" #>> '{portal,welcomeMessage}' = 'Please enter your details to proceed...';

-- 3. Two filler feedback questions repeated the stars and the comment box.
UPDATE "Tenant"
SET "customerExperience" = jsonb_set(
  "customerExperience",
  '{feedback,questions}',
  COALESCE(
    (
      SELECT jsonb_agg(q.item ORDER BY q.place)
      FROM jsonb_array_elements("customerExperience" #> '{feedback,questions}') WITH ORDINALITY AS q(item, place)
      WHERE (COALESCE(q.item ->> 'id', ''), COALESCE(q.item ->> 'label', '')) NOT IN (
        ('fb_q1_rating', 'How was your experience today?'),
        ('fb_q2_comments', 'Any additional feedback?')
      )
    ),
    '[]'::jsonb
  )
)
WHERE jsonb_typeof("customerExperience" #> '{feedback,questions}') = 'array';

-- 4. The feedback switch on the customer experience page did nothing. Owners
-- who turned it off meant "do not ask", so stop asking.
UPDATE "Tenant"
SET "enableSmartReviews" = false
WHERE "customerExperience" #>> '{feedback,enabled}' = 'false';
