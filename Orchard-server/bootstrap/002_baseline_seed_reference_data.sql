--
-- PostgreSQL database dump
--


-- Dumped from database version 16.11 (Debian 16.11-1.pgdg12+1)
-- Dumped by pg_dump version 16.11 (Debian 16.11-1.pgdg12+1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Data for Name: document_categories; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.document_categories (id, code, display_name, description, created_at) VALUES (1, 'LOI', 'Letter of Instruction', 'Documents instructing an expert', '2026-01-20 06:01:03.670879+00');
INSERT INTO public.document_categories (id, code, display_name, description, created_at) VALUES (2, 'EVIDENCE', 'Evidence', 'Medical evidence and attachments', '2026-01-20 06:01:03.670879+00');


--
-- Data for Name: fact_queries; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('9685d8f6-8a16-47a2-8e9b-7410c6dcc569', 'claimant_background', 'demographics', 1, 'What are the claimant''s demographic details (e.g., age, date of birth, gender, ethnicity)?', '{"keyword": ["DOB", "M/F", "ATSI", "UR number", "Medicare number"], "semantic": ["patient demographic information", "client personal details and identifying information", "date of birth and age of patient", "patient gender and sex identification", "ethnicity and cultural background", "Aboriginal or Torres Strait Islander status", "patient registration details", "admission demographics and personal particulars", "claimant biographical information", "patient identification data", "medical record face sheet demographics", "client profile and background information", "injured party personal details", "plaintiff identifying information", "patient age at time of incident", "country of birth and nationality", "Medicare registration details", "hospital admission patient details", "referral letter patient information", "initial assessment demographic data"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What are the claimant''s demographic details (e.g., age, date of birth, gender, ethnicity)?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if the claimant''s date of birth and gender are both documented, each should be a separate statement. If identification numbers appear across multiple documents, each unique identifier warrants its own statement.

### Extraction Guidelines
- Record the claimant''s full name exactly as documented, noting any variations or aliases
- Extract date of birth in the format it appears, and note any calculated age or age at specific events
- Document gender/sex as recorded, noting if biological sex and gender identity are distinguished
- Record ethnicity, cultural background, and country of birth as stated in the records
- Specifically note Aboriginal and/or Torres Strait Islander status if documented
- Extract all identification numbers (UR number, Medicare number, hospital MRN, claim numbers)
- Note the claimant''s address and contact details if relevant to identification
- Record marital status, next of kin, or emergency contacts if documented
- If age is calculated at a specific point in time (e.g., at incident, at assessment), state the reference date
- Note any interpreter requirements or preferred language as this relates to cultural background', NULL, true, '2026-02-03 01:32:21.051931+00', '2026-02-04 23:43:34.685346+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('85946d18-352e-4142-b26a-6a12d55688f3', 'claimant_background', 'family_status', 2, 'What is the claimant''s family status (e.g., marital status, spouse/partner details, children)?', '{"keyword": ["marital status", "next of kin", "de facto", "dependants", "spouse"], "semantic": ["patient marital status married single divorced widowed", "spouse husband wife partner next of kin", "family composition household members", "children dependents sons daughters", "de facto relationship domestic partner", "family history social circumstances", "patient lives with family members", "married with children family unit", "separated from spouse custody arrangements", "emergency contact relationship to patient", "social history family support network", "dependant children ages and number", "blended family step children", "single parent sole carer responsibilities", "partner accompanied patient to appointment", "family responsibilities caring duties", "domestic situation living arrangements", "widowed bereaved loss of spouse", "relationship status cohabiting", "nuclear family extended family support"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What is the claimant''s family status (e.g., marital status, spouse/partner details, children)?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if the claimant has multiple children, each child''s details should be a separate statement. If marital status has changed over time, each status should be recorded separately with relevant dates.

### Extraction Guidelines
- Record the claimant''s current marital status (e.g., single, married, de facto, separated, divorced, widowed)
- Include the spouse or partner''s name if documented
- Note the duration of the marriage or relationship if specified
- Record each child separately, including their name, age, and gender if available
- Distinguish between biological children, stepchildren, and adopted children where documented
- Note any custody arrangements or access arrangements if relevant
- Record whether children are dependants or independent adults
- Include information about who resides in the household with the claimant
- Note any caring responsibilities the claimant has for family members
- Record next of kin details and their relationship to the claimant
- Capture any changes in family circumstances (e.g., recent bereavement, separation)', NULL, true, '2026-02-03 01:32:21.051931+00', '2026-02-04 23:43:34.685346+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('5feb2a72-e763-4db8-810b-cdbc8d71b795', 'claimant_background', 'full_name', 1, 'What is the claimant''s full name and any known aliases?', '{"keyword": [], "semantic": ["claimant", "name", "plaintiff", "patient", "client", "referred", "known as", "also known as", "maiden name", "née"]}', '## Fact Extraction: Full Name and Aliases

### Context
We need to identify the claimant''s full legal name and any other names they may be known by (maiden names, nicknames, aliases).

### Search Instructions
Execute the following searches to find relevant information:

**Semantic searches:**
- search_documents(query="claimant name")
- search_documents(query="plaintiff name")
- search_documents(query="patient name")
- search_documents(query="referred to as")
- search_documents(query="known as")
- search_documents(query="maiden name")

### Response Format
After reviewing search results, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating the fact",
      "confidence": "high|medium|low"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

### Extraction Guidelines
- Record the full legal name including all given names and surname
- Note any previous surnames (e.g., maiden name)
- Record any aliases, nicknames, or alternative spellings mentioned
- Note which documents use which name if there are variations

### General Rules
- Each statement must be independently citable
- Use specific names exactly as found in documents
- Do not infer or assume beyond documented information
- If information is absent, report that in not_found
- Use formal language suitable for medicolegal reports', 'Each fact should be a complete sentence. Include full name with proper capitalisation.', false, '2026-02-02 07:54:48.955894+00', '2026-02-03 01:32:21.051931+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('0d73b483-7200-4ec0-9c4d-a7a05de0e0c6', 'claimant_background', 'date_of_birth', 2, 'What is the claimant''s date of birth and current age?', '{"keyword": [], "semantic": ["date of birth", "DOB", "born", "age", "years old", "birthday"]}', '## Fact Extraction: Date of Birth and Age

### Context
We need to establish the claimant''s date of birth and calculate their current age or age at time of relevant events.

### Search Instructions
Execute the following searches to find relevant information:

**Semantic searches:**
- search_documents(query="date of birth")
- search_documents(query="DOB")
- search_documents(query="born on")
- search_documents(query="age years old")
- search_documents(query="birthday")

### Response Format
After reviewing search results, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating the fact",
      "confidence": "high|medium|low"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

### Extraction Guidelines
- Record the full date of birth in DD/MM/YYYY format where available
- Note the age as stated in documents (and the date that age was recorded)
- If only approximate age is available, note this clearly
- Flag any discrepancies between stated DOB and calculated age

### General Rules
- Each statement must be independently citable
- Use specific dates and ages exactly as found
- Do not infer or assume beyond documented information
- If information is absent, report that in not_found
- Use formal language suitable for medicolegal reports', 'Use Australian date format (DD/MM/YYYY). Note the document date when recording age.', false, '2026-02-02 07:54:48.955894+00', '2026-02-03 01:32:21.051931+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('40a1be22-5936-4b96-9ea9-b79427398a45', 'claimant_background', 'address', 3, 'What is the claimant''s address and living situation?', '{"keyword": [], "semantic": ["address", "residence", "lives at", "residing", "home", "house", "apartment", "unit", "accommodation", "suburb", "postcode"]}', '## Fact Extraction: Address and Living Situation

### Context
We need to establish where the claimant lives and their living arrangements (owns/rents, type of dwelling, who they live with).

### Search Instructions
Execute the following searches to find relevant information:

**Semantic searches:**
- search_documents(query="address residence")
- search_documents(query="lives at residing")
- search_documents(query="home house apartment")
- search_documents(query="accommodation living")
- search_documents(query="suburb postcode")

### Response Format
After reviewing search results, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating the fact",
      "confidence": "high|medium|low"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

### Extraction Guidelines
- Record the full street address if available
- Note the suburb/city and postcode
- Describe the type of dwelling (house, unit, apartment)
- Note ownership status (owns, rents, lives with family)
- Record who else lives at the address if mentioned
- Note any changes in living situation

### General Rules
- Each statement must be independently citable
- Use specific addresses and details exactly as found
- Do not infer or assume beyond documented information
- If information is absent, report that in not_found
- Use formal language suitable for medicolegal reports', 'Include full address where available. Note if address has changed during the claim period.', false, '2026-02-02 07:54:48.955894+00', '2026-02-03 01:32:21.051931+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('ed73407a-6ea4-464f-a295-2345f31cf8ee', 'claimant_background', 'cultural_background', 6, 'What is the claimant''s cultural background (e.g., country of origin, language, cultural identity)?', '{"keyword": ["CALD", "NESB", "country of birth", "interpreter", "ATSI"], "semantic": ["patient country of birth and cultural background", "client ethnicity and national origin", "interpreter required for medical consultation", "non-English speaking background patient", "cultural identity and heritage assessment", "migration history and country of origin", "Aboriginal or Torres Strait Islander status", "culturally and linguistically diverse background", "patient primary language spoken at home", "refugee or migrant health assessment", "cultural considerations in patient care", "ethnic background and ancestry", "patient demographics and nationality", "social history including cultural factors", "language barriers in healthcare communication", "multicultural patient background information", "immigration status and settlement history", "religious and cultural beliefs affecting care", "patient birthplace and years in Australia"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What is the claimant''s cultural background (e.g., country of origin, language, cultural identity)?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if the claimant has lived in multiple countries, each country should be a separate statement. If there are multiple languages spoken or different cultural identifiers noted, each is its own statement.

### Extraction Guidelines
- Record the claimant''s country of birth exactly as documented
- Note any countries of residence or migration pathway separately
- Identify the claimant''s primary language and any other languages spoken
- Document interpreter requirements, including language and whether an interpreter was used
- Record Aboriginal and/or Torres Strait Islander status if documented
- Note ethnic, cultural, or religious identity as stated by the claimant or recorded in documents
- Capture year of arrival in Australia or duration of residence if mentioned
- Document refugee or humanitarian visa status if relevant
- Record any cultural factors noted as affecting healthcare or communication
- Include CALD (Culturally and Linguistically Diverse) or NESB (Non-English Speaking Background) designations if documented', NULL, true, '2026-02-03 01:32:21.051931+00', '2026-02-04 23:43:34.685346+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('36021f5d-c842-4bb2-b2b3-576d48384eaf', 'claimant_background', 'marital_status', 4, 'What is the claimant''s marital status?', '{"keyword": [], "semantic": ["wife", "husband", "spouse", "married", "divorced", "de facto", "partner", "separated", "wedding", "single", "widowed", "relationship"]}', '## Fact Extraction: Marital Status

### Context
We need to establish the claimant''s current marital or relationship status, including spouse/partner details.

### Search Instructions
Execute the following searches to find relevant information:

**Semantic searches:**
- search_documents(query="wife husband spouse")
- search_documents(query="married divorced separated")
- search_documents(query="de facto partner")
- search_documents(query="relationship status")
- search_documents(query="wedding marriage")
- search_documents(query="single widowed")

### Response Format
After reviewing search results, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating the fact",
      "confidence": "high|medium|low"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

### Extraction Guidelines
- Record current marital/relationship status
- Include spouse/partner name if mentioned
- Note duration of marriage/relationship if stated
- Record any previous marriages if mentioned
- Distinguish formal marriage from de facto relationships
- Note date of separation/divorce if applicable

### General Rules
- Each statement must be independently citable
- Use specific names and dates exactly as found
- Do not infer or assume beyond documented information
- If information is absent, report that in not_found
- Use formal language suitable for medicolegal reports', 'Include spouse name and relationship duration where available.', false, '2026-02-02 07:54:48.955894+00', '2026-02-03 01:32:21.051931+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('a3a4f7b4-22ba-4216-9bad-bd8870f61133', 'claimant_background', 'dependents', 5, 'Does the claimant have any dependents or children?', '{"keyword": [], "semantic": ["children", "child", "son", "daughter", "dependent", "kids", "family", "parent", "custody", "care"]}', '## Fact Extraction: Dependents and Children

### Context
We need to establish whether the claimant has any dependents, particularly children, and relevant details about them.

### Search Instructions
Execute the following searches to find relevant information:

**Semantic searches:**
- search_documents(query="children child kids")
- search_documents(query="son daughter")
- search_documents(query="dependent family")
- search_documents(query="parent custody care")

### Response Format
After reviewing search results, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating the fact",
      "confidence": "high|medium|low"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

### Extraction Guidelines
- Record the number of children
- Note children''s names and ages if provided
- Note any children still living at home vs independent
- Record any custody arrangements if mentioned
- Note any other dependents (elderly parents, etc.)
- Record any impact of injury on parenting capacity if mentioned

### General Rules
- Each statement must be independently citable
- Use specific names, ages, and details exactly as found
- Do not infer or assume beyond documented information
- If information is absent, report that in not_found
- Use formal language suitable for medicolegal reports', 'Include number of children, their ages, and living arrangements where available.', false, '2026-02-02 07:54:48.955894+00', '2026-02-03 01:32:21.051931+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('d0fcf95f-e88b-4a00-ad29-10c5f8219ee8', 'claimant_background', 'household_composition', 3, 'Who lives in the claimant''s household?', '{"keyword": ["lives with", "household composition", "resides with", "living arrangements", "social history"], "semantic": ["household members and family composition", "people living at home with patient", "domestic living arrangements", "family structure and dependents", "who resides with the claimant", "home environment and cohabitants", "spouse and children living at residence", "social history family members at home", "patient lives with partner and kids", "shared accommodation arrangements", "domestic situation and housemates", "carer living in the home", "dependent children in household", "next of kin residing with patient", "family support at home", "persons in the home environment", "living with parents or relatives", "marital status and family at residence", "home occupants and living situation", "support network in the household"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
Who lives in the claimant''s household?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if the claimant lives with a spouse and two children, each household member should be documented as a separate statement. If household composition has changed over time, each arrangement should be its own statement.

### Extraction Guidelines
- Identify each individual person living in the household by name where available, or by relationship to the claimant (e.g., spouse, partner, child, parent, sibling, carer)
- Note the ages of children or dependents if documented
- Record any changes in household composition over time, including when people moved in or out
- Capture information about carers or support persons residing in the home
- Document marital status or relationship status where it clarifies living arrangements
- Note if the claimant lives alone, as this is equally relevant information
- Include information about shared custody arrangements affecting household composition
- Record any temporary or permanent changes to living arrangements following injury or illness', NULL, true, '2026-02-03 01:32:21.051931+00', '2026-02-04 23:43:34.685346+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('ab16342b-2d2e-48c7-a2db-87d8ab7eaabe', 'claimant_background', 'current_living_situation', 4, 'What is the claimant''s current living situation (e.g., type of residence, location, living arrangements)?', '{"keyword": ["resides at", "lives with", "home address", "accommodation", "living situation"], "semantic": ["patient current residence and living arrangements", "home environment and accommodation type", "client resides at address with family members", "housing situation and domestic circumstances", "lives independently in own home", "residential aged care facility placement", "supported accommodation group home", "living with spouse partner children", "social history housing and home setup", "discharge destination and living situation", "home modifications and accessibility requirements", "rental property owner occupier housing", "suburb location and dwelling type", "cohabitation arrangements household members", "nursing home hostel assisted living", "temporary accommodation transitional housing", "community living arrangements support needs", "patient demographics residential address", "home visit assessment environment", "independent living unit retirement village"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What is the claimant''s current living situation (e.g., type of residence, location, living arrangements)?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if the claimant has lived at multiple addresses, each residence is a separate statement. If there are multiple household members, each person''s relationship and living arrangement should be documented separately.

### Extraction Guidelines
- Document the specific type of residence (e.g., single-storey house, two-storey home, apartment, unit, townhouse, residential aged care facility, group home, retirement village)
- Record the suburb, city, or region if mentioned
- Identify all individuals living with the claimant, including their relationship (spouse, partner, adult child, parent, carer, housemate)
- Note whether the claimant lives independently, with support, or in a care facility
- Capture ownership status if documented (owner, renter, living with family)
- Record any home modifications or accessibility features mentioned (ramps, rails, stair lift, single-level living)
- Document any changes in living situation over time, with dates where available
- Note any temporary or transitional housing arrangements
- Include details about the home environment relevant to mobility or care needs (stairs, bathroom setup, bedroom location)', NULL, true, '2026-02-03 01:32:21.051931+00', '2026-02-04 23:43:34.685346+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('e3af0e30-ece9-402e-af08-5f03cadbec7d', 'claimant_background', 'lifestyle_factors', 5, 'What are the claimant''s lifestyle habits (e.g., smoking, alcohol use, exercise, diet, hobbies)?', '{"keyword": ["social history", "ETOH", "pack years", "ADLs", "SNAP"], "semantic": ["patient social history and lifestyle habits", "smoking status and tobacco use history", "alcohol consumption and drinking habits", "recreational drug use and substance history", "physical activity and exercise routine", "dietary habits and nutritional intake", "hobbies and recreational activities", "sedentary lifestyle and activity level", "caffeine consumption daily intake", "patient occupational and leisure activities", "health risk behaviours and lifestyle factors", "weight management diet and exercise", "pack year smoking history", "standard drinks per week alcohol", "fitness level and physical conditioning", "sleep habits and rest patterns", "stress management and relaxation activities", "social activities and community involvement", "gambling and risk-taking behaviours", "lifestyle modifications and health changes"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What are the claimant''s lifestyle habits (e.g., smoking, alcohol use, exercise, diet, hobbies)?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if the claimant''s smoking status changed over time, each status should be a separate statement. If there are multiple lifestyle habits documented, each habit is its own statement.

### Extraction Guidelines
- Record smoking status with specificity (e.g., current smoker, ex-smoker, never smoked) including pack-year history where documented
- Document alcohol consumption using standard measures (e.g., standard drinks per day/week) and any noted patterns or concerns
- Note any recreational or illicit drug use, including type, frequency, and duration
- Capture exercise and physical activity levels, including type, frequency, and intensity
- Record dietary information including any special diets, restrictions, or nutritional concerns
- Document hobbies, recreational activities, and leisure pursuits
- Include caffeine consumption patterns where noted
- Record sleep habits and any documented sleep disturbances
- Note any changes in lifestyle habits over time, including dates of changes where available
- Document any lifestyle modifications recommended or undertaken for health reasons', NULL, true, '2026-02-03 01:32:21.051931+00', '2026-02-04 23:43:34.685346+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('fc85976f-e24b-47fd-b0c6-cb8a7343da61', 'claimant_background', 'social_history', 7, 'What is the claimant''s social history and social circumstances at the time of or before injury?', '{"keyword": ["social history", "SHx", "lives with", "occupation", "premorbid"], "semantic": ["patient social history and living situation", "family circumstances and home environment", "employment status and occupation before injury", "marital status and dependents", "recreational activities and hobbies prior to accident", "alcohol tobacco and drug use history", "education level and qualifications", "housing situation and living arrangements", "social support network and relationships", "pre-injury lifestyle and daily activities", "cultural background and language spoken at home", "financial circumstances before accident", "domestic responsibilities and caregiving duties", "community involvement and social participation", "patient background and personal history", "psychosocial assessment and functioning", "activities of daily living prior to injury", "work history and vocational background", "family structure and household composition", "baseline functional capacity and independence"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What is the claimant''s social history and social circumstances at the time of or before injury?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if the claimant has multiple children, each child''s details should be a separate statement. If there are multiple employment positions, residences, or relationships documented, each is its own statement.

### Extraction Guidelines
- **Family and relationships**: Document marital status, spouse/partner details, children (names, ages), other dependents, and significant family relationships
- **Living arrangements**: Record housing type, ownership status, who resided in the household, and any relevant domestic circumstances
- **Employment and education**: Capture occupation, employer, job duties, employment duration, educational qualifications, and vocational training
- **Lifestyle factors**: Note recreational activities, hobbies, sports participation, exercise habits, and social activities
- **Substance use**: Document any recorded history of alcohol consumption, tobacco use, or drug use, including quantities and duration
- **Support networks**: Identify social connections, community involvement, religious or cultural affiliations, and support systems
- **Domestic responsibilities**: Record caregiving duties, household responsibilities, and roles within the family unit
- **Financial context**: Note any documented financial circumstances, income sources, or economic situation prior to injury
- **Functional baseline**: Capture any descriptions of the claimant''s independence, mobility, and capacity for daily activities before injury', NULL, true, '2026-02-03 01:32:21.051931+00', '2026-02-04 23:43:34.685346+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('e0646e0d-aa4b-45c1-bf3d-ea5601f68450', 'claimant_background', 'academic_history', 8, 'What is the claimant''s academic history (e.g., schools attended, qualifications obtained, years of study)?', '{"keyword": ["education", "school", "qualifications", "Year 12", "TAFE"], "semantic": ["educational history and academic background", "schools attended and years of education", "highest level of education completed", "academic qualifications and certificates obtained", "secondary school and high school attendance", "university degree and tertiary education", "TAFE and vocational training completed", "left school at age and year level completed", "learning difficulties and academic performance", "special education and remedial classes", "HSC and school certificate results", "apprenticeship and trade qualifications", "literacy and numeracy abilities", "social history education background", "developmental history schooling", "client completed year 10 education", "graduated from university with degree", "academic achievements and struggles", "dropped out of school early", "educational attainment and training courses"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What is the claimant''s academic history (e.g., schools attended, qualifications obtained, years of study)?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if the claimant attended multiple schools, each school is a separate statement. If the claimant obtained multiple qualifications, each qualification is its own statement.

### Extraction Guidelines
- Record each school attended as a separate fact, including the name of the institution, location if available, and years of attendance
- Document the year level or age at which the claimant left school
- Note all qualifications obtained (e.g., School Certificate, HSC, degrees, trade certificates, diplomas) with the year of completion where available
- Include any TAFE courses, apprenticeships, or vocational training programs
- Record any reported learning difficulties, special education placements, or remedial assistance
- Note academic performance indicators such as grades, class rankings, or specific results
- Document any incomplete studies or courses the claimant withdrew from
- Include literacy and numeracy assessments or reported difficulties
- Capture reasons for leaving school early if documented (e.g., financial, behavioural, family circumstances)
- Record any post-injury or post-incident educational pursuits separately from pre-incident history', NULL, true, '2026-02-03 01:32:21.051931+00', '2026-02-04 23:43:34.685346+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('20aa09fa-2c76-411b-a535-646eae087265', 'claimant_background', 'professional_certifications', 9, 'What professional certifications does the claimant hold (including issuing body and dates)?', '{"keyword": ["Certificate", "AHPRA", "registered", "licensed", "accredited"], "semantic": ["professional certifications and qualifications held by patient", "occupational licenses and credentials", "trade certificates and accreditations", "professional registration with governing body", "vocational qualifications and training completed", "industry certifications and expiry dates", "licensed practitioner registration details", "certificate of competency issued", "professional membership and accreditation status", "workplace qualifications and endorsements", "certified training completion records", "regulatory body registration number", "professional development credentials obtained", "occupational history qualifications and licenses", "credentialing and certification documentation", "skilled trade license holder details", "professional standards board registration", "vocational education certificates awarded", "current and expired professional licenses", "accredited qualifications for employment"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What professional certifications does the claimant hold (including issuing body and dates)?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if the claimant holds multiple certifications, each certification should be a separate statement. If a certification has both an issue date and expiry date, include both in the same statement for that credential.

### Extraction Guidelines
- Record each professional certification, license, or registration as a separate statement
- Include the full name of the certification or license (e.g., "Certificate IV in Training and Assessment")
- Identify the issuing body or governing authority (e.g., "AHPRA", "CPA Australia", "Master Builders Association")
- Include registration or certificate numbers where documented
- Record all relevant dates: date issued, date obtained, expiry date, renewal date
- Note the current status of each credential (current, expired, suspended, cancelled) if documented
- Distinguish between mandatory professional registrations and voluntary certifications
- Include trade licenses, occupational tickets, and workplace-specific credentials
- Record any conditions, restrictions, or endorsements attached to licenses
- Note if certifications required ongoing professional development or continuing education', NULL, true, '2026-02-03 01:32:21.051931+00', '2026-02-04 23:43:34.685346+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('6b314aa4-02d4-4b7b-b8f6-5ba81c4d66e3', 'claimant_background', 'technical_training', 10, 'What technical training has the claimant completed (including provider and dates)?', '{"keyword": ["Certificate II", "Certificate III", "Certificate IV", "TAFE", "RTO"], "semantic": ["technical training completed by client", "vocational education and training history", "TAFE course completion certificate", "trade qualification obtained", "apprenticeship training records", "certificate courses completed with dates", "registered training organisation attendance", "occupational training program participation", "skills training and certification", "workplace training course completion", "educational qualifications and training providers", "competency based training records", "licensed trade certification details", "professional development courses attended", "training institution enrollment history", "vocational rehabilitation training program", "return to work retraining courses", "technical skills assessment and training", "industry certification and accreditation"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What technical training has the claimant completed (including provider and dates)?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if the claimant completed multiple certificates or courses, each qualification is a separate statement. If training was undertaken at different institutions or on different dates, each is its own statement.

### Extraction Guidelines
- Record each qualification separately, including the full certificate name (e.g., "Certificate III in Carpentry")
- Include the training provider name exactly as documented (e.g., "TAFE NSW - Ultimo Campus", "ABC Training RTO")
- Capture completion dates, commencement dates, or date ranges where available
- Note whether qualifications were completed, partially completed, or are ongoing
- Include apprenticeship details such as trade type, employer, and duration
- Record any licences or tickets obtained through training (e.g., forklift licence, white card)
- Distinguish between pre-injury and post-injury training where timing is evident
- Include workplace-based training and short courses if documented
- Note any training undertaken as part of rehabilitation or return-to-work programs', NULL, true, '2026-02-03 01:32:21.051931+00', '2026-02-04 23:43:34.685346+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('3f3ec500-d105-40ef-a3a0-492c8ca6a6fa', 'claimant_background', 'chronological_work_experience', 11, 'What is the claimant''s chronological work history (employers, job titles, dates of employment)?', '{"keyword": ["employment history", "work history", "employer", "occupation", "job title"], "semantic": ["employment history and work background", "previous employers and job positions held", "occupational history timeline", "work experience and career progression", "dates of employment at various companies", "job titles and roles performed", "vocational history and work record", "employer names and duration of employment", "patient''s occupation and workplace details", "work capacity and employment status", "pre-injury employment background", "return to work history", "labour market history", "workplace and employer information", "ceased employment and job changes", "duties performed at previous jobs", "full time and part time work history", "self-employed business history", "current and former occupations", "vocational assessment employment details"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What is the claimant''s chronological work history (employers, job titles, dates of employment)?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. Each employment position should be recorded as a separate statement, including the employer name, job title, and dates where available.

### Extraction Guidelines
- Record each employment position as a separate fact statement
- Include the employer/company name exactly as documented
- Include the specific job title or position held
- Include start and end dates of employment where available (use exact dates, months/years, or approximate timeframes as documented)
- Note whether employment was full-time, part-time, or casual if specified
- Include self-employment or business ownership details separately
- Record any gaps in employment if explicitly mentioned
- Note the reason for leaving each position if documented (e.g., resignation, redundancy, injury-related cessation)
- Distinguish between pre-injury and post-injury employment where relevant
- Include any return-to-work attempts or modified duties arrangements
- Record current employment status (employed, unemployed, retired, on workers compensation)', NULL, true, '2026-02-03 01:32:21.051931+00', '2026-02-04 23:43:34.685346+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('793c38d3-35af-4096-894b-0ef3c90bf2df', 'comprehensive_summary', 'contributing_factors', 12, 'What contributing factors to the injury or condition are mentioned?', '{"keyword": ["contributed to", "contributing factor", "causally related", "materially contributed", "pre-existing", "prior history of", "secondary to", "as a result of", "due to", "caused by", "attributable to", "exacerbated by", "aggravated by", "precipitated by", "in the context of", "on a background of", "underlying", "predisposed", "risk factor", "mechanism of injury", "MOI", "aetiology", "etiology", "multifactorial"], "semantic": ["contributing factors to injury", "causation analysis", "mechanism of injury", "predisposing factors", "risk factors for condition", "aggravating factors", "exacerbating circumstances", "underlying conditions", "pre-existing conditions", "comorbidities contributing", "precipitating events", "antecedent causes", "multifactorial aetiology", "causal relationship", "material contribution", "degenerative changes", "occupational factors", "workplace hazards", "environmental factors", "lifestyle factors", "biomechanical factors", "psychosocial factors", "delayed recovery factors", "yellow flags", "barriers to recovery", "constitutional factors", "genetic predisposition", "prior trauma history", "cumulative trauma", "repetitive strain", "overuse injury", "accident circumstances", "incident description", "how injury occurred"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What contributing factors to the injury or condition are mentioned?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple contributing factors are identified, each factor should be a separate statement. If there are multiple pre-existing conditions, mechanisms, or causal opinions, each is its own statement.

### Extraction Guidelines
- Distinguish between primary causes, contributing factors, and aggravating factors
- Record the specific mechanism of injury (e.g., lifting, twisting, fall, impact)
- Note all pre-existing conditions mentioned as relevant to the current presentation
- Capture degenerative or age-related changes identified as contributing factors
- Document occupational factors such as repetitive tasks, postures, or workplace hazards
- Include lifestyle factors such as smoking, obesity, or activity levels if mentioned as relevant
- Record psychosocial factors or "yellow flags" identified as barriers to recovery
- Note any expert opinions on causation, including apportionment between factors
- Capture constitutional or genetic factors mentioned as predisposing elements
- Document any prior injuries or trauma to the same body region
- Record cumulative or repetitive strain as distinct from acute injury mechanisms', NULL, true, '2026-02-04 23:43:34.7007+00', '2026-02-04 23:43:34.7007+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('328f6fb6-0834-4246-ad8c-2e4feb1331aa', 'claimant_background', 'business_ownership_details', 12, 'Has the claimant owned any businesses (including business name, type, dates, and role)?', '{"keyword": ["self-employed", "business owner", "director", "sole trader", "ABN"], "semantic": ["business ownership history", "self-employed occupation details", "company director role", "sole trader business activities", "partnership in business venture", "employment as business owner", "commercial enterprise ownership", "proprietor of business", "managing director position", "small business operator", "work history self-employment", "occupational background business management", "ABN registered business activities", "client runs own company", "entrepreneurial work history", "business interests and investments", "trading name and business structure", "ceased business operations", "current and previous employment business owner", "financial interest in company"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
Has the claimant owned any businesses (including business name, type, dates, and role)?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if the claimant owned multiple businesses, each business should be a separate statement. If there are multiple roles, dates of operation, or business structures, each is its own statement.

### Extraction Guidelines
- Record the full legal name and any trading names of each business
- Capture the business type or structure (e.g., sole trader, partnership, Pty Ltd, trust)
- Document the claimant''s specific role (e.g., owner, director, partner, shareholder, operator)
- Include start dates and end dates for each business involvement where available
- Note the nature of the business activities or industry sector
- Record any ABN or ACN numbers if documented
- Capture reasons for business cessation if provided (e.g., sold, closed, injury-related)
- Document any employees or scale of operations if mentioned
- Note if the claimant is currently active in any business capacity
- Record any business-related income or financial details if relevant to the query', NULL, true, '2026-02-03 01:32:21.051931+00', '2026-02-04 23:43:34.685346+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('ff7c4065-9cb7-41ce-bcad-19b6e8ec0451', 'claimant_background', 'key_roles_and_responsibilities', 13, 'What were the claimant''s key roles and responsibilities in each position held?', '{"keyword": ["duties", "occupation", "employed as", "work history", "job title"], "semantic": ["job duties and responsibilities", "employment history and work roles", "occupational tasks performed at work", "position held and job title", "work capacity and functional demands", "pre-injury employment duties", "vocational history and job requirements", "physical demands of occupation", "workplace responsibilities and tasks", "career history and employment positions", "job description and role requirements", "work activities before injury", "occupational background and experience", "employment details and job functions", "duties performed in previous roles", "work history summary", "patient occupation and employment", "functional job analysis", "supervisory responsibilities at work", "manual handling duties at workplace"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What were the claimant''s key roles and responsibilities in each position held?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if the claimant held multiple positions, each position and its associated duties should be documented as separate statements. If there are multiple responsibilities within a single role, each significant duty warrants its own statement.

### Extraction Guidelines
- Document each position held with the employer name, job title, and dates of employment where available
- Extract specific duties and responsibilities for each role separately
- Note physical demands including lifting, standing, sitting, manual handling, and repetitive tasks
- Record supervisory responsibilities including number of staff managed
- Capture hours worked (full-time, part-time, shift work, overtime requirements)
- Document any specialised skills, certifications, or qualifications required for each role
- Note the industry or sector for each position
- Record any changes in duties or responsibilities over time within the same role
- Distinguish between pre-injury and post-injury employment where relevant
- Include information about workplace environment and conditions where documented', NULL, true, '2026-02-03 01:32:21.051931+00', '2026-02-04 23:43:34.685346+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('47399ddb-0188-4d94-b208-599c72f9770a', 'claimant_background', 'employment_transitions', 14, 'What employment transitions has the claimant experienced (e.g., promotions, redundancies, resignations, career changes)?', '{"keyword": ["made redundant", "ceased work", "employment terminated", "resigned from", "return to work"], "semantic": ["employment history and job changes", "career progression and promotions", "termination of employment", "redundancy and retrenchment", "resignation from position", "change of occupation", "work capacity assessment", "return to work program", "vocational rehabilitation", "job loss due to injury", "unable to continue previous employment", "modified duties at work", "ceased employment", "occupational history timeline", "demotion or reduced responsibilities", "workplace restructure", "fitness for work assessment", "employment status changes following injury", "career transition after illness", "pre-injury occupation and current employment"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What employment transitions has the claimant experienced (e.g., promotions, redundancies, resignations, career changes)?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if the claimant has held multiple positions or experienced several employment transitions, each transition is a separate statement. If there are multiple dates, employers, or reasons for employment changes, each is its own statement.

### Extraction Guidelines
- Record each employment transition separately, including the type of transition (promotion, redundancy, resignation, termination, career change)
- Include the employer name, position title, and date of each transition where documented
- Note the reason for each transition if stated (e.g., injury, restructure, voluntary resignation, performance)
- Capture any transitions from full-time to part-time work, or from regular duties to modified duties
- Document any periods of unemployment and the circumstances surrounding them
- Record return to work attempts and outcomes, including any graduated return to work programs
- Note any vocational retraining, rehabilitation programs, or career changes following injury
- Include any work capacity assessments or fitness for work evaluations that resulted in employment changes
- Distinguish between pre-injury and post-injury employment status where relevant
- Record any loss of employment benefits, reduced hours, or changes to employment conditions', NULL, true, '2026-02-03 01:32:21.051931+00', '2026-02-04 23:43:34.685346+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('c4eeef5f-4960-44ac-a6de-3622454ff98e', 'claimant_background', 'inconsistencies_or_gaps', 15, 'Are there any inconsistencies or gaps in the documented personal, educational, or employment history?', '{"keyword": ["poor historian", "inconsistent history", "discrepancy noted", "unable to verify", "conflicting information"], "semantic": ["patient personal history inconsistencies", "employment history gaps unexplained periods", "educational background discrepancies", "work history timeline contradictions", "biographical information conflicts", "self-reported history versus documented records", "chronological gaps in employment", "inconsistent statements about work capacity", "discrepancies between reported and verified history", "social history documentation conflicts", "occupational history missing periods", "conflicting accounts of injury circumstances", "unreliable historian noted", "collateral history differs from patient report", "vocational assessment discrepancies", "timeline inconsistencies in medical records", "contradictory information in clinical notes", "gaps in treatment history unexplained", "credibility concerns patient history", "surveillance findings inconsistent with reported limitations"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
Are there any inconsistencies or gaps in the documented personal, educational, or employment history?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if there are multiple inconsistencies identified, each should be a separate statement. If different clinicians noted different discrepancies, each observation is its own statement.

### Extraction Guidelines
- Document each specific inconsistency or discrepancy as a separate fact, including the source and date where the inconsistency was noted
- Record any gaps in employment or educational history, specifying the time periods involved
- Note any instances where clinicians have documented concerns about the reliability of the history provided (e.g., "poor historian," "inconsistent account")
- Capture discrepancies between the claimant''s self-reported history and information from collateral sources, employers, or official records
- Document any conflicting accounts of injury circumstances or mechanism of injury across different consultations
- Record surveillance findings that contradict reported functional limitations, including dates and specific observations
- Note any unexplained periods in the treatment timeline or gaps in medical care
- Include the specific dates, clinicians, and sources when documenting each inconsistency
- Distinguish between minor discrepancies (e.g., slight date variations) and material inconsistencies that may affect credibility', NULL, true, '2026-02-03 01:32:21.051931+00', '2026-02-04 23:43:34.685346+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('7f855290-7b57-42c3-8a9c-201e080643c6', 'comprehensive_summary', 'document_date', 1, 'What is the date of the medical document?', '{"keyword": ["Date:", "Dated:", "Date of Report:", "Report Date:", "Examination Date:", "Date of Examination:", "Consultation Date:", "Date of Assessment:", "Date of Service:", "Re:", "Dear Doctor", "Dear Colleague", "To Whom It May Concern", "MEDICAL REPORT", "MEDICOLEGAL REPORT", "Date of Birth:", "DOB:", "Date of Injury:", "DOI:"], "semantic": ["document date", "date of report", "date of examination", "consultation date", "assessment date", "report prepared on", "date of service", "appointment date", "clinical notes date", "letter dated", "medical report header", "document prepared", "date of attendance", "review date", "date of injury", "date of incident", "referral date", "admission date", "discharge date", "treatment date", "when was this written", "report timestamp", "medical certificate date"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What is the date of the medical document?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. If multiple documents are present with different dates, each document date should be recorded as a separate statement.

### Extraction Guidelines
- The document date is distinct from other dates such as date of birth, date of injury, or dates of past appointments mentioned within the document
- Look for dates appearing at the top of letters, in headers, or following formal salutations
- Common formats include: "15 March 2024", "15/03/2024", "March 15, 2024", or "2024-03-15"
- If the document is a letter, the date typically appears above or below the recipient''s address
- For medical reports, check immediately after the title or in a dedicated "Report Date" field
- Distinguish between the date the document was written and dates of examinations or consultations described within it
- If multiple dates could represent the document date, identify the most prominent or formally stated one', NULL, true, '2026-02-04 23:43:34.7007+00', '2026-02-04 23:43:34.7007+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('81ae38d6-1d68-4736-8c81-901997cc3f9c', 'comprehensive_summary', 'practitioner_name', 2, 'What is the name of the medical practitioner who authored the document?', '{"keyword": ["Prepared by:", "Report by:", "Author:", "Examining Practitioner:", "Dr ", "MBBS", "FRACP", "FRACS", "FRANZCP", "Yours faithfully", "Yours sincerely", "Medical Practitioner", "Specialist", "Provider No", "AHPRA"], "semantic": ["author of report", "prepared by doctor", "medical practitioner signature", "examining physician", "reporting clinician", "medical expert opinion", "independent medical examiner", "treating doctor details", "specialist assessment author", "medico-legal report prepared by", "consultant who examined", "medical officer certification", "practitioner qualifications credentials", "doctor letterhead", "signed by registered medical practitioner"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What is the name of the medical practitioner who authored the document?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple practitioners authored different documents, each author should be recorded as a separate statement. If qualifications or registration details are provided, these should be separate statements.

### Extraction Guidelines
- Look for the practitioner''s full name including title (e.g., Dr, Professor, Associate Professor)
- Record medical qualifications exactly as stated (e.g., MBBS, FRACP, FRACS, FRANZCP, PhD)
- Note the practitioner''s specialty or area of practice if mentioned
- Capture AHPRA registration numbers or Medicare provider numbers if present
- Check letterheads, signature blocks, and closing sections of correspondence
- Distinguish between the authoring practitioner and other practitioners mentioned in the document
- If multiple documents exist with different authors, extract each author separately with reference to their respective document
- Record the practitioner''s practice name or clinic affiliation if provided', NULL, true, '2026-02-04 23:43:34.7007+00', '2026-02-04 23:43:34.7007+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('2b7ccb4b-db25-4964-9dbc-f17fd0c97cf3', 'comprehensive_summary', 'practitioner_credentials', 3, 'What are the credentials and qualifications of the medical practitioner?', '{"keyword": ["MBBS", "FRACGP", "FRACS", "FRACP", "FRANZCP", "FACEM", "FANZCA", "MD", "PhD", "AHPRA", "Fellow of", "Member of", "registered medical practitioner", "specialist registration", "vocational registration", "curriculum vitae", "qualifications:", "MBChB", "BMed", "AMA", "RACGP", "RACS"], "semantic": ["doctor qualifications and training", "medical practitioner credentials", "physician board certification", "specialist registration", "medical degree and education", "professional memberships and fellowships", "years of clinical experience", "treating doctor background", "expert witness qualifications", "medical school graduation", "postgraduate medical training", "hospital appointments and positions", "areas of specialisation", "curriculum vitae medical professional", "practitioner registration status", "continuing professional development", "academic appointments", "published research and papers", "clinical expertise and competence"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What are the credentials and qualifications of the medical practitioner?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if a practitioner holds multiple degrees, each degree is a separate statement. If they have multiple fellowship qualifications or hospital appointments, each is its own statement.

### Extraction Guidelines
- Record the full name and title of each medical practitioner along with their credentials
- Extract each qualification separately (e.g., MBBS, FRACS, PhD as individual statements)
- Note the institution and year of graduation for degrees where documented
- Record specialist college fellowships with the full college name and year of admission
- Document AHPRA registration status and registration number if provided
- Extract current and past hospital appointments with positions held
- Note years of clinical experience and specific areas of specialisation
- Record academic appointments including university affiliations and titles
- Document any expert witness experience or medicolegal qualifications
- Include professional memberships and committee positions
- Note any published research, papers, or academic contributions mentioned', NULL, true, '2026-02-04 23:43:34.7007+00', '2026-02-04 23:43:34.7007+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('2e46b857-3e0c-4ea5-bf67-2bd84ecb2e38', 'comprehensive_summary', 'practitioner_specialty_role', 4, 'What is the specialty or role of the medical practitioner?', '{"keyword": ["MBBS", "FRACP", "FRACS", "FRANZCP", "FAFRM", "FANZCA", "FRACGP", "VMO", "IME", "Dr.", "Prof.", "specialist rooms", "referred by", "referral to", "under the care of", "reviewed by", "seen by", "consulting", "Fellow of", "staff specialist"], "semantic": ["medical specialty", "treating physician", "specialist doctor", "medical practitioner role", "consultant physician", "general practitioner GP", "surgeon orthopedic neurosurgeon", "psychiatrist psychologist", "rehabilitation physician", "pain specialist", "occupational physician", "independent medical examiner", "treating doctor qualifications", "medical officer", "registrar consultant", "allied health professional", "physiotherapist occupational therapist", "nursing staff", "emergency physician", "radiologist reporting doctor", "anaesthetist", "cardiologist neurologist", "rheumatologist", "sports medicine physician"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What is the specialty or role of the medical practitioner?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple practitioners are identified, each practitioner''s specialty or role should be a separate statement. If a practitioner holds multiple qualifications or roles, each should be documented separately.

### Extraction Guidelines
- Record the full name of each medical practitioner along with their specialty or role
- Include formal qualifications and fellowship designations (e.g., MBBS, FRACP, FRACS, FRANZCP)
- Distinguish between treating practitioners and independent medical examiners
- Note the context in which the practitioner was involved (e.g., treating surgeon, IME psychiatrist, rehabilitation consultant)
- Capture both medical specialists and allied health professionals (physiotherapists, occupational therapists, psychologists)
- Record academic titles where present (Professor, Associate Professor)
- Note hospital appointments or practice affiliations if documented
- Differentiate between registrars, consultants, and staff specialists where indicated', NULL, true, '2026-02-04 23:43:34.7007+00', '2026-02-04 23:43:34.7007+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('b4f36331-8238-42ab-9c82-f02f1ae08010', 'comprehensive_summary', 'document_type', 5, 'What type of medical document is this (e.g., Independent Medical Examination, Treater Report)?', '{"keyword": ["INDEPENDENT MEDICAL EXAMINATION", "IME REPORT", "MEDICOLEGAL REPORT", "MEDICO-LEGAL", "RE:", "Dear Doctor", "Dear Solicitor", "I was asked to", "instructed to examine", "instructed to assess", "At your request", "PURPOSE OF ASSESSMENT", "REASON FOR REFERRAL", "WorkCover", "CTP", "TAC", "SIRA", "WPI", "AMA Guides", "GEPIC", "PIRS", "treating specialist", "treating practitioner"], "semantic": ["independent medical examination report", "IME assessment", "medicolegal examination", "treating doctor report", "treater report", "medical assessment report", "specialist consultation report", "expert medical opinion", "permanent impairment assessment", "whole person impairment evaluation", "fitness for duty assessment", "capacity evaluation", "medico-legal report", "clinical notes", "progress notes", "discharge summary", "referral letter", "medical certificate", "workers compensation medical", "impairment rating evaluation", "functional capacity evaluation", "independent assessment", "examining physician report", "medical panel opinion", "file review report"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What type of medical document is this (e.g., Independent Medical Examination, Treater Report)?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if the document contains multiple indicators of document type, each indicator should be a separate statement.

### Extraction Guidelines
- Identify the document title or heading that explicitly states the document type
- Note the stated purpose of the assessment or examination
- Identify whether the author is a treating practitioner or independent examiner
- Record the instructing party (insurer, solicitor, employer, treating doctor)
- Note any regulatory scheme references (WorkCover, CTP, TAC, SIRA) that indicate document context
- Identify if the document is for impairment assessment (WPI, AMA Guides, GEPIC, PIRS)
- Distinguish between clinical treatment notes and medicolegal assessment reports
- Note the format indicators (letter format to solicitor vs. clinical notes format)', NULL, true, '2026-02-04 23:43:34.7007+00', '2026-02-04 23:43:34.7007+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('a3c5e0ac-de60-45ed-b3b5-fea62820327a', 'comprehensive_summary', 'diagnostic_statements', 6, 'What are the complete diagnostic statements provided?', '{"keyword": ["Diagnosis:", "Dx:", "DIAGNOSIS", "PRINCIPAL DIAGNOSIS", "DISCHARGE DIAGNOSIS", "Assessment:", "Impression:", "ICD-10", "ICD-10-AM", "diagnostic statement", "CLINICAL DIAGNOSIS", "Diagnoses:", "PRIMARY DIAGNOSIS", "SECONDARY DIAGNOSIS"], "semantic": ["diagnosis", "diagnostic impression", "clinical diagnosis", "final diagnosis", "principal diagnosis", "working diagnosis", "differential diagnosis", "assessment and plan", "medical condition identified", "clinical findings", "diagnostic conclusion", "presenting complaint diagnosis", "confirmed diagnosis", "provisional diagnosis", "discharge diagnosis", "admitting diagnosis", "primary condition", "secondary diagnosis", "comorbid conditions", "pathological diagnosis", "radiological diagnosis", "clinical impression", "diagnostic formulation", "medical opinion diagnosis", "ICD diagnosis", "diagnosed with", "condition consistent with"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What are the complete diagnostic statements provided?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple diagnoses are listed, each diagnosis should be a separate statement. If the same condition is diagnosed at different times or by different clinicians, each instance is its own statement.

### Extraction Guidelines
- Record each diagnosis exactly as stated in the medical records, including any qualifying terms (e.g., "suspected," "probable," "consistent with," "rule out")
- Include the date of diagnosis when documented
- Include the diagnosing clinician or facility when identified
- Capture ICD-10 or ICD-10-AM codes when provided alongside diagnostic statements
- Distinguish between principal/primary diagnoses and secondary/comorbid conditions
- Note whether diagnoses are provisional, confirmed, or differential
- Record diagnoses from all sources including discharge summaries, clinic letters, radiology reports, pathology reports, and specialist consultations
- Preserve the exact diagnostic terminology used by clinicians', NULL, true, '2026-02-04 23:43:34.7007+00', '2026-02-04 23:43:34.7007+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('64f21f66-736e-4da5-a24d-a3f16e9f3a4c', 'initial_treatment', 'injuries_sustained', 6, 'What musculoskeletal injuries were sustained and diagnosed?', '{"keyword": ["ICD-10", "M54", "S83", "S43", "S93", "WAD", "ATFL", "ACL", "PCL", "MCL", "SLAP", "TFCC", "OA", "DDD", "MRI report", "X-ray report", "CT findings", "impression:", "diagnosis:", "clinical findings"], "semantic": ["musculoskeletal injury diagnosis", "orthopaedic assessment findings", "fracture dislocation sprain strain", "bone joint muscle tendon ligament injury", "soft tissue damage", "skeletal trauma", "back injury lumbar cervical thoracic", "shoulder knee hip ankle wrist injury", "rotator cuff tear meniscus ACL", "disc herniation bulge protrusion", "radiculopathy nerve impingement", "contusion laceration to muscle", "whiplash associated disorder", "degenerative changes trauma related", "range of motion limitation", "physical examination musculoskeletal", "imaging findings X-ray MRI CT scan", "orthopaedic surgeon report", "physiotherapy initial assessment", "mechanism of injury", "clinical diagnosis impression", "presenting complaint pain swelling", "traumatic injury sustained"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What musculoskeletal injuries were sustained and diagnosed?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple injuries were diagnosed, each injury is a separate statement. If imaging revealed multiple findings, each finding is its own statement. If diagnoses were made on different dates or by different clinicians, each is recorded separately.

### Extraction Guidelines
- Record each diagnosed injury as a separate statement, including the specific anatomical location and nature of injury
- Include the date of diagnosis and the diagnosing clinician or facility where documented
- Capture the mechanism of injury if linked to a specific diagnosis
- Document imaging findings separately from clinical diagnoses, noting the imaging modality and date
- Record grading or severity classifications (e.g., Grade II sprain, WAD Grade III)
- Include laterality (left/right) and specific anatomical structures affected
- Note any pre-existing versus incident-related conditions if distinguished in records
- Capture ICD-10 codes alongside their corresponding diagnoses when documented', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('0a332f0a-649d-488d-91bf-72d9c23f2d6a', 'comprehensive_summary', 'documented_symptoms', 7, 'What symptoms are documented in the report?', '{"keyword": ["c/o", "Hx", "HPI", "ROS", "O/E", "Sx", "complains of", "reports", "denies", "presents with", "/10", "VAS", "NPRS"], "semantic": ["symptoms reported by patient", "clinical presentation", "patient complaints", "presenting symptoms", "signs and symptoms", "subjective complaints", "chief complaint", "history of presenting illness", "patient reported outcomes", "physical examination findings", "clinical manifestations", "symptomatology", "pain description", "functional limitations", "disability symptoms", "injury symptoms", "medical history", "review of systems", "patient describes", "onset of symptoms", "aggravating factors", "alleviating factors", "nature of pain", "severity of symptoms", "duration of symptoms", "associated symptoms", "neurological symptoms", "psychological symptoms", "physical symptoms", "current complaints"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What symptoms are documented in the report?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if a patient reports multiple symptoms, each symptom should be its own statement. If symptoms are described at different dates or with different characteristics, each instance is its own statement.

### Extraction Guidelines
- Document each symptom separately, including its location, quality, severity, and duration when available
- Include pain ratings (e.g., VAS scores, numeric pain scales) with the specific value documented
- Capture both positive findings (symptoms present) and pertinent negatives (symptoms specifically denied)
- Note the source of the symptom report (patient-reported vs. clinically observed)
- Include temporal information such as onset, frequency, and progression of symptoms
- Document aggravating and alleviating factors associated with each symptom
- Record any functional impact described in relation to symptoms
- Distinguish between current symptoms and historical symptoms when dates are provided
- Include psychological and cognitive symptoms alongside physical symptoms', NULL, true, '2026-02-04 23:43:34.7007+00', '2026-02-04 23:43:34.7007+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('c32575ce-3c82-4c12-8f47-82657f069f81', 'comprehensive_summary', 'documented_conditions', 8, 'What conditions are documented in the report?', '{"keyword": ["Diagnosis:", "Diagnoses:", "ICD-10", "Principal diagnosis", "Secondary diagnosis", "Impression:", "Assessment:", "Problem list", "Conditions treated", "History of", "Hx of", "Dx:", "DDx:"], "semantic": ["diagnosis", "medical conditions", "clinical findings", "presenting complaint", "symptoms reported", "pathology identified", "disease process", "injury sustained", "impairment", "comorbidities", "pre-existing conditions", "differential diagnosis", "clinical impression", "medical history", "health problems", "disorders", "ailments", "physical examination findings", "diagnostic conclusions", "treatment indications", "functional limitations", "prognosis", "sequelae", "complications"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What conditions are documented in the report?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if a patient has multiple diagnoses, each diagnosis should be a separate statement. If conditions have associated details such as severity, laterality, or onset date, include these within the relevant statement.

### Extraction Guidelines
- Document each condition as a separate statement, including the full diagnostic terminology used
- Distinguish between principal/primary diagnoses and secondary/incidental conditions
- Note whether conditions are described as pre-existing, current, or resolved
- Include ICD-10 codes when documented alongside the condition name
- Capture the source of the diagnosis (e.g., clinical examination, imaging, specialist opinion)
- Record any stated causation or mechanism of injury associated with conditions
- Note severity descriptors (mild, moderate, severe) and chronicity (acute, chronic, recurrent)
- Include anatomical specificity and laterality (left, right, bilateral) as documented
- Distinguish between confirmed diagnoses and differential or provisional diagnoses', NULL, true, '2026-02-04 23:43:34.7007+00', '2026-02-04 23:43:34.7007+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('51319766-09ef-4a7c-904a-1393edd2899b', 'comprehensive_summary', 'injury_mechanism', 9, 'What is stated about the mechanism of injury?', '{"keyword": ["MOI", "mechanism:", "sustained when", "occurred when", "injury caused by", "HPC", "history of injury", "presenting complaint", "MVA", "RTA", "fall from", "struck by", "lifting injury", "twisting injury", "hyperextension", "hyperflexion", "direct blow", "crush injury"], "semantic": ["mechanism of injury", "how the injury occurred", "cause of injury", "mode of injury", "injury causation", "manner of injury", "traumatic event description", "accident circumstances", "injury sustained when", "force applied to body", "biomechanics of injury", "impact mechanism", "nature and cause of injury", "precipitating event", "how the accident happened", "injury aetiology", "trauma mechanism", "physical forces involved", "body position at time of injury", "direction of force", "history of presenting complaint", "patient reports that", "incident description", "workplace accident details", "motor vehicle accident mechanism"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What is stated about the mechanism of injury?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if there were multiple incidents or injuries, each mechanism should be documented separately. If different sources describe the mechanism differently, each account should be its own statement.

### Extraction Guidelines
- Document the specific activity being performed at the time of injury (e.g., lifting, bending, driving)
- Record the exact body position or posture described at the moment of injury
- Note the direction and type of force involved (e.g., axial loading, rotational, hyperflexion)
- Capture any objects, equipment, or environmental factors involved in the incident
- Include heights of falls, speeds of vehicles, or weights of objects where documented
- Record the date, time, and location of the incident if provided
- Document whether the onset was sudden or gradual
- Note any protective equipment worn or safety measures in place
- Distinguish between the patient''s self-reported mechanism and clinician-documented observations
- Record any discrepancies between different accounts of the mechanism', NULL, true, '2026-02-04 23:43:34.7007+00', '2026-02-04 23:43:34.7007+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('d867e214-5974-4b13-aa8a-e469de261be3', 'comprehensive_summary', 'injury_progression', 10, 'What is stated about the progression of the injury?', '{"keyword": ["since the injury", "over time", "progressively", "has worsened", "has improved", "unchanged since", "deteriorated", "stable condition", "getting worse", "gradual decline", "maximum medical improvement", "MMI", "at time of review", "compared to previous", "natural progression"], "semantic": ["injury progression over time", "condition worsening", "deterioration of symptoms", "clinical course", "disease trajectory", "healing progress", "recovery timeline", "symptom evolution", "functional decline", "improvement noted", "condition stabilised", "prognosis assessment", "natural history of injury", "degenerative changes", "chronic progression", "acute to chronic transition", "longitudinal assessment", "serial examination findings", "treatment response", "ongoing symptoms", "permanent impairment development", "gradual onset", "exacerbation of condition", "sequelae development"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What is stated about the progression of the injury?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if symptoms worsened at different time points, each instance is a separate statement. If multiple body parts or conditions have different progression patterns, each is its own statement.

### Extraction Guidelines
- Document the temporal sequence of symptom changes with specific dates or timeframes where available
- Distinguish between subjective reports of progression (claimant''s account) and objective clinical findings
- Note any comparisons made between examinations or assessments at different time points
- Record statements about whether the condition has plateaued, reached MMI, or is expected to continue changing
- Capture any causal attributions regarding what influenced the progression (e.g., treatment, re-injury, natural course)
- Include both positive progression (improvement) and negative progression (deterioration)
- Note any pre-existing conditions that may have been aggravated or accelerated by the index injury
- Record specific functional changes over time (e.g., range of motion, strength, capacity)', NULL, true, '2026-02-04 23:43:34.7007+00', '2026-02-04 23:43:34.7007+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('e34cab47-9db1-4c7a-b4dd-784d708c3e3b', 'comprehensive_summary', 'causation_statements', 11, 'What statements are made regarding causative factors?', '{"keyword": ["caused by", "as a result of", "secondary to", "attributable to", "arising out of", "in the course of", "material contribution", "significant contributing factor", "but for", "on the balance of probabilities", "causally related", "causal connection", "mechanism of injury"], "semantic": ["causation", "contributing factors", "etiology", "mechanism of injury", "cause of condition", "precipitating factors", "aggravating factors", "risk factors", "pathogenesis", "onset circumstances", "injury causation", "causal relationship", "causal link", "attributed to", "resulted from", "secondary to", "arising from", "due to workplace injury", "work-related factors", "pre-existing conditions", "degenerative changes", "trauma history", "incident description", "mechanism of disease", "predisposing factors", "exacerbating factors", "material contribution", "but for causation", "substantial contributing factor"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What statements are made regarding causative factors?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple factors contributed to a condition, each factor is a separate statement. If different experts provide different causation opinions, each opinion is its own statement.

### Extraction Guidelines
- Capture the specific mechanism of injury as described (e.g., lifting, twisting, repetitive motion, impact)
- Record the date and circumstances of the incident or onset
- Note any causal opinions expressed by treating doctors, specialists, or independent medical examiners
- Identify pre-existing conditions and whether they are considered relevant to causation
- Document any statements about degenerative changes versus acute injury
- Extract opinions on whether the condition is work-related, including the degree of contribution
- Note aggravating or exacerbating factors that worsened a pre-existing condition
- Capture legal causation language (e.g., "material contribution," "but for," "substantial contributing factor")
- Record any disputes or conflicting opinions regarding causation
- Include statements about what the condition is NOT attributed to, if relevant', NULL, true, '2026-02-04 23:43:34.7007+00', '2026-02-04 23:43:34.7007+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('87982d5d-4090-4051-9aff-1efcc164eaa3', 'comprehensive_summary', 'current_treatment_regimen', 13, 'What is the current treatment regimen including exact dosages?', '{"keyword": ["mg daily", "mg bd", "mg tds", "mg nocte", "mg PRN", "twice daily", "three times daily", "once daily", "current medications", "medication list", "Rx", "mane", "mcg", "units", "PBS", "S8", "Schedule 8"], "semantic": ["current medications", "prescribed treatment", "medication regimen", "drug dosage", "pharmaceutical management", "therapeutic plan", "medication schedule", "prescription details", "daily medications", "treatment protocol", "pharmacotherapy", "dose frequency", "medication list", "ongoing treatment", "drug therapy", "medicine administration", "clinical management plan", "regular medications", "maintenance therapy", "prescribed drugs and doses"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What is the current treatment regimen including exact dosages?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. Each medication should be documented as a separate statement, including the drug name, dosage, frequency, and route of administration where available.

### Extraction Guidelines
- Record each medication as a separate fact statement with its complete prescribing details
- Include the exact dosage (e.g., 50mg, 100mcg, 10 units) as documented
- Specify frequency using standard terminology (e.g., once daily, twice daily, BD, TDS, PRN)
- Note the route of administration where documented (oral, subcutaneous, topical, inhaled)
- Distinguish between regular medications and PRN medications
- Include the prescribing clinician and date of prescription where available
- Note any recent medication changes, cessations, or dose adjustments
- Record Schedule 8 or controlled substance status where indicated
- Include PBS or private prescription status if documented
- Capture any documented indication or reason for each medication
- Note any documented allergies or contraindications that affect the regimen', NULL, true, '2026-02-04 23:43:34.7007+00', '2026-02-04 23:43:34.7007+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('7f99ac95-ecf7-4404-9499-f87415b2d885', 'comprehensive_summary', 'recommended_interventions', 14, 'What interventions are recommended?', '{"keyword": ["recommend", "advised", "suggest", "plan of care", "Rx", "TDS", "PRN", "refer to", "trial of"], "semantic": ["recommended treatment", "treatment plan", "management recommendations", "therapeutic interventions", "clinical recommendations", "suggested management", "proposed treatment", "care plan", "treatment options", "medical management", "rehabilitation program", "therapy recommendations", "conservative management", "surgical intervention", "pharmacological treatment", "non-pharmacological treatment", "allied health referral", "specialist referral", "physiotherapy program", "psychological intervention", "pain management strategy", "lifestyle modifications", "exercise program", "occupational therapy", "multidisciplinary approach", "treatment goals", "clinical guidelines", "best practice treatment", "evidence-based intervention"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What interventions are recommended?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple treatments are recommended, each recommendation is a separate statement. If different practitioners make different recommendations, each is its own statement with attribution.

### Extraction Guidelines
- Identify the recommending clinician and their specialty for each intervention
- Note the date of each recommendation where available
- Distinguish between current recommendations and historical/completed treatments
- Capture specific details such as medication dosages, treatment frequency, and duration
- Differentiate between recommendations that have been actioned versus those pending or declined
- Include referrals to specialists or allied health professionals with the specific discipline named
- Note any conditional recommendations (e.g., "if conservative treatment fails, consider surgery")
- Capture recommendations for investigations or further assessments
- Record any recommendations regarding work capacity, restrictions, or modifications
- Include self-management strategies and lifestyle recommendations', NULL, true, '2026-02-04 23:43:34.7007+00', '2026-02-04 23:43:34.7007+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('29e57bd3-5770-4b51-90e8-aa07d6c41034', 'comprehensive_summary', 'rejected_contraindicated_treatments', 15, 'What treatments have been rejected or noted as contraindicated?', '{"keyword": ["contraindicated", "not indicated", "CI:", "C/I", "refused", "declined", "not suitable", "not recommended", "precluded", "excluded", "unable to tolerate", "hypersensitivity to", "allergic to", "not a candidate", "withheld", "avoided due to", "ruled out"], "semantic": ["contraindicated treatment", "treatment not recommended", "therapy rejected", "declined treatment options", "unsuitable for treatment", "treatment precluded", "medication contraindication", "adverse reaction risk", "treatment refused by patient", "not a candidate for surgery", "procedure not indicated", "alternative treatment considered", "treatment avoided due to", "medical contraindications", "drug interactions preventing treatment", "allergy precludes medication", "comorbidities preventing treatment", "treatment withheld", "therapy discontinued", "not appropriate for this patient", "relative contraindication", "absolute contraindication", "treatment exclusion criteria", "failed treatment attempt", "treatment intolerance"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What treatments have been rejected or noted as contraindicated?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple medications are contraindicated, each should be a separate statement. If a treatment was rejected for multiple reasons, each reason-treatment pair is its own statement.

### Extraction Guidelines
- Distinguish between absolute contraindications (must never be used) and relative contraindications (use with caution or avoided due to preference)
- Identify the specific reason for each contraindication or rejection (e.g., allergy, drug interaction, comorbidity, patient refusal)
- Note who made the determination (treating physician, specialist, patient) when documented
- Include the date when a treatment was contraindicated or rejected if available
- Capture any documented allergies or hypersensitivities that preclude specific medications
- Record failed treatment attempts that led to discontinuation or avoidance
- Note if alternative treatments were recommended in place of contraindicated options
- Include surgical procedures the patient was deemed not a candidate for and the reason', NULL, true, '2026-02-04 23:43:34.7007+00', '2026-02-04 23:43:34.7007+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('8cda381d-9f3a-4c16-8a1b-ba9d639aadc8', 'comprehensive_summary', 'treatment_decision_reasoning', 16, 'What reasoning is provided for treatment decisions?', '{"keyword": ["in view of", "given the", "due to", "because of", "therefore recommend", "decision was made to", "opted for", "in light of", "considering the", "rationale", "indicated for", "warranted", "appropriate given", "best practice", "guidelines recommend", "MDT discussion", "case conference"], "semantic": ["treatment rationale", "clinical reasoning", "justification for therapy", "medical decision making", "treatment plan explanation", "clinical judgment", "therapeutic reasoning", "why treatment was chosen", "basis for management", "indication for treatment", "clinical indication", "treatment options considered", "risk benefit analysis", "patient factors considered", "contraindications assessed", "alternative treatments discussed", "evidence-based recommendation", "prognosis considerations", "goals of care discussion", "shared decision making", "informed consent discussion", "treatment necessity", "medical justification", "clinical appropriateness", "differential diagnosis reasoning", "why conservative management", "surgical indication", "medication rationale"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What reasoning is provided for treatment decisions?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of reasoning should be its own object in the facts array. For example, if multiple factors influenced a single treatment decision, each factor is a separate statement. If different treatments have different rationales, each rationale is its own statement.

### Extraction Guidelines
- Capture the specific clinical reasoning linking patient presentation to treatment choice
- Document any risk-benefit analyses with the specific risks and benefits mentioned
- Record patient-specific factors cited as influencing decisions (e.g., age, comorbidities, preferences)
- Note references to clinical guidelines, protocols, or evidence-based recommendations
- Include any alternatives that were considered and reasons for rejection
- Document MDT or case conference recommendations with the reasoning provided
- Capture contraindications or precautions that influenced treatment selection
- Record any prognostic factors cited in treatment planning
- Note shared decision-making discussions and patient preferences documented
- Include the treating clinician''s name and specialty when attributing reasoning', NULL, true, '2026-02-04 23:43:34.7007+00', '2026-02-04 23:43:34.7007+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('6900b883-fec3-4a23-b582-79a9231483a6', 'comprehensive_summary', 'work_capacity_statements', 17, 'What specific statements are made about work capacity?', '{"keyword": ["fit for pre-injury duties", "unfit for usual occupation", "capacity for employment", "suitable employment", "no current work capacity", "SIRA", "WorkCover", "Certificate of Capacity", "hours per week", "fit for selected duties", "totally unfit", "partially unfit", "current weekly earnings", "CWC", "PIAWE", "whole person impairment"], "semantic": ["work capacity assessment", "fitness for duty", "ability to perform job duties", "functional capacity evaluation", "return to work recommendations", "employment restrictions", "occupational limitations", "suitable duties", "modified work duties", "hours per week capable", "physical capacity for work", "vocational assessment", "inability to work", "work tolerance", "job demands analysis", "pre-injury duties", "current employment status", "work prognosis", "earning capacity", "labour market assessment", "sedentary work capacity", "light duties", "full duties", "unfit for work", "partially fit for work", "workplace modifications", "sustainable employment", "work readiness"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What specific statements are made about work capacity?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple practitioners have provided work capacity opinions, each opinion is a separate statement. If work capacity has changed over time, each assessment date and finding is its own statement.

### Extraction Guidelines
- Record the source of each work capacity opinion (treating doctor, IME, vocational assessor, insurer)
- Include the date of each work capacity assessment or certificate
- Specify exact hours per week if stated (e.g., "fit for 15 hours per week")
- Note the category of fitness: totally unfit, partially unfit, fit for selected duties, fit for pre-injury duties
- Capture any specific restrictions or limitations mentioned (e.g., no lifting over 5kg, no prolonged standing)
- Record any timeframes given for return to work or review periods
- Include pre-injury employment details and hours when stated
- Note any discrepancies between different assessors'' opinions on work capacity
- Capture statements about suitable or alternative employment options
- Record any earning capacity assessments or calculations', NULL, true, '2026-02-04 23:43:34.7007+00', '2026-02-04 23:43:34.7007+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('2a09beb9-91a3-4905-bdb7-41ffb220cf7e', 'initial_treatment', 'initial_hospital_treatment', 7, 'What treatment was provided during the initial hospital attendance?', '{"keyword": ["ED notes", "A&E", "emergency department", "triage category", "presenting to hospital", "on arrival", "initial management", "treatment given", "medications given", "procedures performed", "discharge summary", "admitted under", "seen by", "analgesia", "Panadol", "Endone", "morphine", "tetanus", "sutures", "X-ray", "CT scan", "bloods taken"], "semantic": ["initial hospital treatment", "emergency department care", "first presentation management", "acute treatment provided", "hospital admission care", "presenting complaint management", "initial medical intervention", "emergency room assessment and treatment", "first attendance clinical care", "acute hospital management", "treatment on arrival", "initial resuscitation", "first aid administered", "stabilisation treatment", "immediate medical care", "triage and treatment", "medications administered in ED", "procedures performed on presentation", "initial nursing care", "investigations ordered on admission", "pain management emergency", "wound care initial", "splinting immobilisation", "IV fluids administered", "oxygen therapy provided"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What treatment was provided during the initial hospital attendance?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple medications were administered, each medication is a separate statement. If multiple procedures were performed, each procedure is its own statement.

### Extraction Guidelines
- Record the date and name of the hospital or emergency department attended
- Document each medication administered separately, including drug name, dose, route, and time if available
- Record each investigation ordered (X-rays, CT scans, blood tests, ECG) as individual statements
- Note all procedures performed (wound closure, splinting, catheterisation, suturing) separately
- Include triage category assigned and vital signs recorded on arrival
- Document any specialist consultations or reviews that occurred during the initial attendance
- Record oxygen therapy, IV fluid administration, or other supportive measures
- Note the treating clinicians by name and specialty where documented
- Distinguish between treatments provided in the emergency department versus those commenced after formal admission
- Record disposition (discharged, admitted, transferred) and any discharge medications or instructions', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('1274be98-bb92-493a-a608-b7d409205c31', 'comprehensive_summary', 'workplace_restrictions', 18, 'What workplace restrictions are detailed?', '{"keyword": ["fit for pre-injury duties", "unfit for work", "fit for selected duties", "suitable duties program", "current work capacity", "no current work capacity", "NCWC", "RTW", "WorkCover", "capacity certificate", "certificate of capacity", "work restrictions", "kg limit", "hours per day", "hours per week", "avoid", "must not", "should not", "precluded from"], "semantic": ["workplace restrictions", "work limitations", "occupational restrictions", "return to work conditions", "modified duties", "light duties", "work capacity", "fitness for duty", "job modifications", "activity restrictions at work", "lifting restrictions", "hours restrictions", "physical limitations employment", "vocational limitations", "suitable duties", "work tolerance", "functional restrictions", "employment capacity", "duties the worker can perform", "tasks to avoid", "ergonomic requirements", "graduated return to work", "workplace accommodations", "job task analysis", "physical demands", "sedentary work only", "no heavy lifting", "restricted hours"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What workplace restrictions are detailed?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple restrictions are documented on different dates or by different practitioners, each is a separate statement. If there are specific weight limits, hour restrictions, or prohibited tasks, each should be its own statement.

### Extraction Guidelines
- Record the specific restriction (e.g., "no lifting over 5kg," "limited to 4 hours per day")
- Include the date the restriction was imposed and by whom (treating doctor, IME, etc.)
- Note the work capacity status (fit for pre-injury duties, fit for selected duties, no current work capacity)
- Document any time-limited restrictions with their expected duration
- Capture graduated return-to-work plans with specific stages and timeframes
- Record any ergonomic requirements or workplace modifications specified
- Note tasks or activities the claimant is precluded from performing
- Include any changes to restrictions over time as separate statements', NULL, true, '2026-02-04 23:43:34.7007+00', '2026-02-04 23:43:34.7007+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('aa901fbe-c71a-41df-9d13-0c77682653f1', 'comprehensive_summary', 'activities_daily_living_impact', 19, 'What comments are made about impact on activities of daily living?', '{"keyword": ["ADLs", "ADL", "activities of daily living", "IADL", "instrumental activities", "Barthel Index", "FIM score", "Functional Independence Measure", "modified independence", "requires assistance", "unable to perform", "self-care deficit", "WHODAS", "Katz Index", "OT assessment", "home duties", "personal hygiene"], "semantic": ["activities of daily living", "ADL limitations", "functional capacity", "self-care abilities", "independent living skills", "personal care tasks", "bathing dressing grooming", "mobility impairment", "household tasks difficulty", "domestic activities", "functional limitations", "daily functioning impact", "independence level", "assistance required", "carer support needs", "physical restrictions daily life", "occupational therapy assessment", "functional assessment", "disability impact", "quality of life impairment", "toileting hygiene", "meal preparation difficulty", "shopping cleaning limitations", "driving capacity", "leisure activities affected", "social participation restrictions", "work capacity impact", "sedentary activities", "lifting carrying restrictions", "walking tolerance", "sitting standing tolerance"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What comments are made about impact on activities of daily living?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if the claimant has difficulty with multiple ADLs, each limitation should be a separate statement. If different clinicians have assessed functional capacity at different times, each assessment finding is its own statement.

### Extraction Guidelines
- Document specific ADL limitations mentioned (e.g., "requires assistance with showering," "unable to dress independently")
- Note who reported the limitation (claimant self-report, family member, treating practitioner, independent assessor)
- Include any formal assessment scores (Barthel Index, FIM, WHODAS, Katz Index) with dates
- Capture the degree of limitation (independent, modified independent, requires supervision, requires assistance, dependent)
- Record any aids or equipment used to assist with ADLs
- Note changes in ADL capacity over time if documented
- Include instrumental ADLs such as cooking, cleaning, shopping, driving, and financial management
- Document any occupational therapy assessments and recommendations
- Capture information about carer assistance and support needs', NULL, true, '2026-02-04 23:43:34.7007+00', '2026-02-04 23:43:34.7007+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('72eaf8e0-bb57-48f5-b120-22bf2268ce45', 'comprehensive_summary', 'domestic_social_activities_impact', 20, 'What is stated about the impact on domestic and social activities?', '{"keyword": ["ADLs", "activities of daily living", "domestic activities", "social activities", "home duties", "IADL", "instrumental activities", "loss of amenities", "gratuitous care", "Sullivan v Gordon", "domestic assistance", "Griffiths v Kerkemeyer"], "semantic": ["impact on daily living activities", "social functioning limitations", "domestic duties capacity", "household task difficulties", "recreational activities restrictions", "leisure activity participation", "family relationship effects", "social isolation", "community participation", "home maintenance ability", "cooking cleaning gardening", "self-care activities", "hobbies and interests", "social engagement", "interpersonal relationships", "quality of life impact", "functional limitations at home", "lifestyle modifications", "activity restrictions", "domestic responsibilities", "social withdrawal", "inability to perform housework", "reduced independence", "assistance required at home", "loss of enjoyment of life"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What is stated about the impact on domestic and social activities?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if the subject can no longer perform multiple specific tasks, each task limitation is a separate statement. If assistance is provided by different people or for different activities, each is its own statement.

### Extraction Guidelines
- Document specific domestic tasks the subject can no longer perform or has difficulty with (e.g., vacuuming, mowing lawns, lifting heavy items)
- Note any tasks that require assistance and identify who provides that assistance
- Record the frequency and duration of any gratuitous care or paid assistance received
- Capture pre-injury versus post-injury comparisons for domestic and social functioning
- Document specific hobbies, sports, or recreational activities that have been curtailed or abandoned
- Note impacts on family roles and relationships (e.g., parenting duties, spousal responsibilities)
- Record any social withdrawal, reduced community participation, or isolation
- Include quantifiable information where available (hours of assistance, frequency of activities)
- Document any adaptive strategies or modifications the subject has implemented', NULL, true, '2026-02-04 23:43:34.7007+00', '2026-02-04 23:43:34.7007+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('49846847-89d9-4ac9-a6bb-e351f7fa2815', 'comprehensive_summary', 'expected_outcomes', 21, 'What statements are made about expected outcomes?', '{"keyword": ["prognosis is", "expected to", "likely to", "anticipated that", "outlook is", "probable that", "should be able to", "unlikely to", "guarded prognosis", "poor prognosis", "good prognosis", "favourable prognosis", "unfavourable prognosis", "in my opinion", "I expect", "it is expected", "MMI", "permanent and stationary"], "semantic": ["expected outcomes", "prognosis", "anticipated recovery", "future outlook", "predicted course", "likely progression", "treatment expectations", "recovery trajectory", "functional prognosis", "return to work expectations", "long-term outlook", "expected improvement", "anticipated disability", "projected healing time", "rehabilitation goals", "expected functional capacity", "likelihood of recovery", "permanent impairment prediction", "clinical course expectations", "vocational prognosis", "expected residual symptoms", "anticipated limitations", "healing prognosis", "outcome prediction", "future capacity", "expected plateau", "maximum medical improvement", "stabilisation of condition"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What statements are made about expected outcomes?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple clinicians provide different prognoses, each is a separate statement. If there are separate prognoses for different conditions or body parts, each is its own statement.

### Extraction Guidelines
- Attribute each prognostic statement to the specific clinician or expert who made it, including their qualifications and the date of the opinion
- Distinguish between short-term and long-term prognosis statements
- Capture specific timeframes mentioned (e.g., "expected to recover within 6-12 months")
- Note any conditions or qualifications attached to prognoses (e.g., "provided he undergoes surgery")
- Record statements about maximum medical improvement (MMI) or when the condition is expected to stabilise
- Include percentage estimates of recovery or improvement where stated
- Capture both positive and negative prognostic indicators mentioned
- Note any statements about expected permanent impairment or residual symptoms
- Record vocational and return-to-work prognoses separately from medical prognoses
- Include any stated assumptions or contingencies underlying the prognostic opinion', NULL, true, '2026-02-04 23:43:34.7007+00', '2026-02-04 23:43:34.7007+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('5fc16eda-c956-4832-b970-454a9742f550', 'comprehensive_summary', 'recovery_timeline_predictions', 22, 'What timeline predictions are made for recovery?', '{"keyword": ["MMI", "maximum medical improvement", "weeks", "months", "return to work", "RTW", "pre-injury duties", "full recovery", "partial recovery", "permanent", "ongoing", "indefinite", "expected to recover", "anticipated to return", "stable and stationary", "work capacity", "fitness for work"], "semantic": ["recovery timeline", "prognosis duration", "expected healing time", "return to work timeframe", "rehabilitation period", "anticipated recovery", "time to maximum medical improvement", "healing prognosis", "functional recovery estimate", "treatment duration prediction", "weeks to months recovery", "long-term outcome expectations", "gradual improvement expected", "resolution of symptoms timeframe", "projected return to normal activities", "recovery milestones", "future medical outlook", "consolidation of injury", "stabilisation of condition", "permanent impairment timeline", "fitness for duties timeframe", "capacity restoration period"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What timeline predictions are made for recovery?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if different clinicians provide different timeline estimates, each is a separate statement. If there are predictions for different conditions or body parts, each is its own statement.

### Extraction Guidelines
- Record the specific timeframe mentioned (e.g., "6-8 weeks," "3-6 months," "12 months post-injury")
- Note who made the prediction (treating doctor, IME assessor, specialist) and when
- Distinguish between predictions for different injuries or conditions if multiple exist
- Capture whether recovery is expected to be full, partial, or if permanent impairment is anticipated
- Record any conditions or contingencies attached to timeline predictions (e.g., "provided surgery is successful")
- Note specific return to work predictions including capacity levels (full duties, modified duties, hours per week)
- Identify any statements about MMI or when the condition is expected to stabilise
- Record conflicting prognoses from different sources as separate statements', NULL, true, '2026-02-04 23:43:34.7007+00', '2026-02-04 23:43:34.7007+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('46141f8b-ed3e-4133-abb9-18bfadf2f171', 'comprehensive_summary', 'factors_affecting_recovery', 23, 'What factors affecting recovery are noted?', '{"keyword": ["prognosis", "guarded prognosis", "poor prognosis", "good prognosis", "favourable", "unfavourable", "maximum medical improvement", "MMI", "permanent impairment", "WPI", "whole person impairment", "barriers to return to work", "RTW", "GRTW", "biopsychosocial", "chronicity", "deconditioning", "non-compliance", "malingering", "symptom magnification"], "semantic": ["recovery factors", "prognostic indicators", "healing potential", "barriers to recovery", "rehabilitation outlook", "factors influencing outcome", "recovery prognosis", "impediments to healing", "positive prognostic factors", "negative prognostic factors", "delayed recovery", "expected recovery timeframe", "complicating factors", "comorbidities affecting treatment", "psychosocial factors", "return to work capacity", "functional restoration", "treatment compliance", "motivation for recovery", "age related healing", "pre-existing conditions", "lifestyle factors health", "obesity impact recovery", "smoking healing", "diabetes wound healing", "mental health recovery", "depression anxiety prognosis", "social support recovery", "workplace factors rehabilitation", "pain catastrophizing", "illness beliefs", "secondary gain", "yellow flags", "red flags recovery"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What factors affecting recovery are noted?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single factor affecting recovery"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct factor should be its own object in the facts array. For example, if multiple comorbidities are noted, each is a separate statement. If both positive and negative prognostic factors are identified, each factor is its own statement.

### Extraction Guidelines
- Distinguish between positive prognostic factors (e.g., young age, good motivation, strong social support) and negative prognostic factors (e.g., obesity, smoking, psychological comorbidities)
- Document any stated prognosis with the clinician''s exact terminology (e.g., "guarded," "poor," "favourable")
- Capture specific comorbidities noted as affecting recovery (diabetes, cardiovascular disease, mental health conditions)
- Record psychosocial barriers including depression, anxiety, pain catastrophizing, fear-avoidance behaviours, and illness beliefs
- Note any references to yellow flags or biopsychosocial factors identified
- Document lifestyle factors explicitly linked to recovery (smoking status, BMI, activity level)
- Capture any stated timeframes for expected recovery or maximum medical improvement
- Record compliance or motivation issues if documented
- Note workplace or occupational factors affecting return to work potential', NULL, true, '2026-02-04 23:43:34.7007+00', '2026-02-04 23:43:34.7007+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('f79704e4-6d81-4dc8-96a6-b45db489b15e', 'initial_treatment', 'surgical_procedures_performed', 8, 'What surgical procedures were performed, including date, site, type of procedure, and significant findings?', '{"keyword": ["OPERATION REPORT", "OPERATIVE NOTE", "PROCEDURE NOTE", "Date of Surgery", "Date of Procedure", "Operation Date", "Surgeon:", "Assistant:", "Anaesthetist:", "PROCEDURE:", "FINDINGS:", "INDICATION:", "EBL:", "MBS item", "item number", "ORIF", "TKR", "THR", "ACL reconstruction", "L4/5", "L5/S1", "C5/6", "POST-OP", "PRE-OP"], "semantic": ["surgical procedure performed", "operation report", "operative findings", "intraoperative findings", "surgical intervention", "procedure undertaken", "surgery performed", "theatre report", "operating theatre", "surgical site", "incision made", "excision of", "resection performed", "repair of", "reconstruction surgery", "arthroscopy performed", "laparoscopic procedure", "open surgery", "surgical exploration", "debridement performed", "fixation of fracture", "joint replacement", "spinal surgery", "decompression surgery", "fusion procedure", "discectomy", "laminectomy", "surgical findings revealed", "noted intraoperatively", "visualised during surgery", "pathology identified", "tissue removed", "specimen sent", "blood loss estimated", "anaesthetic given", "general anaesthesia", "post-operative diagnosis", "pre-operative diagnosis", "indication for surgery", "consent for procedure", "surgical complications", "date of operation", "operating surgeon"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What surgical procedures were performed, including date, site, type of procedure, and significant findings?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. Each surgical procedure should generate multiple statements covering: the date of surgery, the surgeon, the anatomical site, the procedure type, and significant findings. If multiple procedures were performed, each procedure requires its own set of statements.

### Extraction Guidelines
- Record the exact date of each surgical procedure in DD/MM/YYYY format where available
- Identify the operating surgeon by name and specialty where documented
- Specify the anatomical site with laterality (left/right) and precise location (e.g., "left knee", "L4/5 disc", "right shoulder")
- Document the exact procedure name as stated in the operative report (e.g., "open reduction internal fixation", "total knee replacement", "L4/5 discectomy")
- Extract all significant intraoperative findings including pathology observed, tissue condition, and abnormalities noted
- Record pre-operative and post-operative diagnoses separately if they differ
- Note any specimens sent for histopathology and results if documented
- Include estimated blood loss, duration of surgery, and anaesthetic type if recorded
- Document any intraoperative complications or unexpected findings
- Distinguish between primary procedures and revision surgeries', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('332e09ea-75a5-4711-b456-fc498d84f65e', 'comprehensive_summary', 'maximum_medical_improvement', 24, 'What statements are made about maximum medical improvement?', '{"keyword": ["MMI", "maximum medical improvement", "stable and stationary", "permanent impairment", "WPI", "AMA Guides", "SIRA", "GEPIC", "DRE", "reached MMI", "at MMI"], "semantic": ["maximum medical improvement", "MMI determination", "reached maximum recovery", "condition has stabilized", "no further improvement expected", "treatment plateau", "permanent and stationary", "stable and stationary", "end of healing period", "recovery prognosis", "future treatment unlikely to improve", "condition unlikely to change", "permanent impairment assessment", "fitness for work assessment", "return to work capacity", "ongoing treatment requirements", "further surgery not indicated", "rehabilitation complete", "functional capacity stable", "impairment rating", "whole person impairment", "treatment has concluded", "medical discharge", "final medical assessment"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What statements are made about maximum medical improvement?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple practitioners have provided MMI opinions, each opinion is a separate statement. If different body parts have different MMI statuses or impairment ratings, each is its own statement.

### Extraction Guidelines
- Record the exact date when MMI was determined and by which practitioner
- Note the specific terminology used (MMI, stable and stationary, permanent and stationary)
- Capture any whole person impairment (WPI) percentages and the assessment methodology (e.g., AMA Guides edition, DRE method, GEPIC)
- Document which body parts or conditions have reached MMI and which have not
- Record any statements about whether further treatment is expected to improve the condition
- Note any qualifications or caveats to MMI opinions (e.g., "MMI subject to review if symptoms worsen")
- Capture opinions on future treatment needs despite MMI status
- Record any disagreements between practitioners regarding MMI status
- Note the assessment framework used (e.g., SIRA guidelines, workers compensation legislation)', NULL, true, '2026-02-04 23:43:34.7007+00', '2026-02-04 23:43:34.7007+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('ffa8b313-ccf0-4efe-a652-72443aee3cbf', 'comprehensive_summary', 'impairment_ratings', 25, 'What specific impairment ratings are quoted?', '{"keyword": ["% WPI", "% whole person impairment", "WPI of", "PIRS", "DRE Category", "AMA Guides", "TEMSKI", "GEPIC", "impairment rating of", "assessed at %", "total impairment", "combined impairment", "Table 17-2", "Table 17-4", "Chapter 17"], "semantic": ["whole person impairment", "permanent impairment assessment", "WPI rating percentage", "impairment evaluation", "disability rating", "functional impairment level", "AMA Guides assessment", "permanent disability percentage", "impairment determination", "degree of impairment", "loss of function rating", "medical impairment evaluation", "permanent incapacity assessment", "injury severity rating", "impairment class assignment", "DRE category", "range of motion impairment", "psychiatric impairment rating scale", "upper extremity impairment", "lower extremity impairment", "spine impairment rating"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What specific impairment ratings are quoted?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple body parts have been assessed, each rating is a separate statement. If different assessors have provided different ratings, each is its own statement.

### Extraction Guidelines
- Record the exact percentage or rating value as stated (e.g., "5% WPI", "DRE Category II")
- Identify the body part or system being rated (e.g., cervical spine, lumbar spine, upper extremity, psychiatric)
- Note the assessment framework used (e.g., AMA Guides 5th Edition, PIRS, TEMSKI, GEPIC)
- Include the name and specialty of the assessing practitioner
- Record the date of the assessment
- Distinguish between individual body part ratings and combined/total WPI
- Note any references to specific tables or chapters from the AMA Guides
- Capture any DRE categories or impairment classes assigned
- Record PIRS class and median scores separately for psychiatric assessments
- Note if ratings are described as interim, final, or subject to review', NULL, true, '2026-02-04 23:43:34.7007+00', '2026-02-04 23:43:34.7007+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('c342e3f1-61c7-4954-9240-3b7b69856d03', 'comprehensive_summary', 'whole_person_impairment_percentage', 26, 'What whole person impairment percentage is documented?', '{"keyword": ["WPI", "% WPI", "whole person impairment", "AMA Guides", "AMA 5th edition", "TEMSKI", "GEPIC", "DRE category", "impairment class", "combined values", "Table 17-4", "permanent impairment", "threshold", "greater than 10%", ">10% WPI", "maximum medical improvement"], "semantic": ["whole person impairment assessment", "WPI rating determination", "permanent impairment evaluation", "impairment percentage calculation", "degree of permanent disability", "functional impairment rating", "AMA Guides assessment", "permanent impairment percentage", "total body impairment", "impairment class assignment", "disability rating evaluation", "combined impairment value", "medical impairment assessment", "permanent loss of function", "impairment benefits calculation", "WorkCover impairment assessment", "SIRA permanent impairment", "injury impairment determination"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What whole person impairment percentage is documented?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple body parts have been assessed, each WPI rating should be a separate statement. If assessments were conducted on different dates or by different assessors, each should be its own statement.

### Extraction Guidelines
- Record each WPI percentage with the specific body part or system assessed (e.g., cervical spine, lumbar spine, upper extremity, psychiatric)
- Note the assessment methodology used (e.g., AMA Guides 5th edition, DRE method, ROM method)
- Include the DRE category or impairment class where specified
- Document combined WPI values when multiple impairments are assessed together
- Record the name and specialty of the assessing medical practitioner
- Note the date of assessment and whether maximum medical improvement (MMI) was reached
- Identify whether the WPI meets relevant thresholds (e.g., greater than 10% for certain claims)
- Distinguish between preliminary assessments and final determinations
- Note any disputes or differing opinions between assessors regarding WPI percentages', NULL, true, '2026-02-04 23:43:34.7007+00', '2026-02-04 23:43:34.7007+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('b7001a5b-157d-434c-aea5-4d6b973341d7', 'comprehensive_summary', 'impairment_qualifying_statements', 27, 'What qualifying statements are made about impairment?', '{"keyword": ["WPI", "whole person impairment", "DRE", "AMA Guides", "TEMSKI", "GEPIC", "not at maximum medical improvement", "MMI", "subject to reassessment", "provisional assessment", "Table 9.4", "Chapter 13", "permanent impairment not assessable", "condition not stable", "caveat", "qualification"], "semantic": ["impairment rating assessment", "degree of impairment", "permanent impairment evaluation", "whole person impairment", "functional impairment level", "impairment qualifications and limitations", "qualifying factors for impairment", "impairment caveats and conditions", "restrictions on impairment assessment", "impairment opinion limitations", "provisional impairment rating", "maximum medical improvement", "impairment not yet stabilised", "subject to review impairment", "conditional impairment assessment", "impairment may change", "further treatment may affect impairment", "uncertain prognosis impairment", "impairment assessment assumptions", "basis for impairment rating", "factors affecting impairment determination"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What qualifying statements are made about impairment?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct qualifying statement should be its own object in the facts array. For example, if an assessor states the claimant is not at MMI and also notes the rating may change with further treatment, these are two separate statements.

### Extraction Guidelines
- Capture any statement indicating the impairment rating is provisional, conditional, or subject to review
- Note statements about whether maximum medical improvement (MMI) has or has not been reached
- Extract any caveats about the stability or permanence of the condition
- Include statements about how further treatment may affect the impairment rating
- Record any assumptions explicitly stated as underlying the impairment assessment
- Capture qualifications about the methodology used (e.g., AMA Guides edition, specific tables or chapters applied)
- Note any statements indicating the assessment is based on limited information or records
- Include any reservations about prognosis affecting the impairment determination
- Extract statements about conditions that could not be rated and the reasons given', NULL, true, '2026-02-04 23:43:34.7007+00', '2026-02-04 23:43:34.7007+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('eac7ce0e-5bca-48b7-9b48-1d3a4f6ca4e1', 'initial_treatment', 'post_operative_instructions', 9, 'What were the post-operative instructions following any surgical procedures?', '{"keyword": ["post-op instructions", "discharge summary", "on discharge", "advised to", "instructed to", "patient education", "given instructions", "reviewed with patient", "return precautions", "red flags", "NWB", "WBAT", "PRN", "TDS", "BD", "review in"], "semantic": ["post-operative instructions", "discharge instructions after surgery", "post-surgical care plan", "wound care instructions", "activity restrictions after operation", "post-op medication instructions", "surgical aftercare advice", "recovery instructions following procedure", "discharge planning post surgery", "home care after operation", "follow-up appointment instructions", "dressing change instructions", "weight bearing restrictions", "return to work advice post surgery", "warning signs to watch for after surgery", "when to seek medical attention post-op", "pain management after procedure", "physiotherapy instructions post-operative", "rehabilitation protocol after surgery", "dietary restrictions post surgery", "mobilisation instructions", "suture removal appointment", "wound observation instructions", "DVT prophylaxis instructions", "compression stocking instructions"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What were the post-operative instructions following any surgical procedures?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if different instructions were given for wound care and activity restrictions, each is a separate statement. If multiple follow-up appointments were scheduled, each is its own statement.

### Extraction Guidelines
- Record each specific instruction as a separate fact, linking it to the relevant surgical procedure and date where documented
- Include the name of the procedure and date of surgery when stating post-operative instructions
- Document specific medication instructions including drug names, dosages, frequencies (e.g., TDS, BD, PRN), and duration
- Record weight-bearing status using both abbreviations and full descriptions (e.g., "non-weight bearing (NWB) for 6 weeks")
- Capture specific timeframes for restrictions, follow-up appointments, and return to activities
- Document any warning signs or red flags the patient was instructed to monitor
- Include details of wound care such as dressing changes, suture removal dates, and showering instructions
- Record physiotherapy or rehabilitation instructions and any referrals made
- Note who provided the instructions (surgeon, nursing staff, physiotherapist) where documented
- Capture any written materials or information sheets provided to the patient', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('f0465dd0-546a-410d-be39-26f15c10f3ad', 'comprehensive_summary', 'assessment_tools_used', 28, 'What assessment tools were used for impairment evaluation?', '{"keyword": ["AMA Guides", "GEPIC", "TEMSKI", "DRS", "DASH", "Oswestry", "SF-36", "DASS-21", "WHODAS", "GAF", "WPI", "DRE", "ROM", "VAS", "PIRS", "Table 9.4", "Table 11", "5th edition", "4th edition", "SIRA guidelines", "WorkCover guides", "COMCARE"], "semantic": ["impairment assessment tools", "functional capacity evaluation", "disability rating scale", "whole person impairment", "permanent impairment assessment", "clinical assessment instruments", "standardized evaluation measures", "impairment rating methodology", "functional assessment questionnaire", "disability evaluation criteria", "objective clinical findings", "range of motion measurement", "pain assessment scale", "psychological testing instruments", "cognitive assessment tools", "physical examination findings", "diagnostic criteria applied", "validated assessment measures", "impairment percentage calculation", "medico-legal evaluation methods"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What assessment tools were used for impairment evaluation?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple assessment tools were used, each tool is a separate statement. If a tool was applied to assess a specific body system or condition, that context should be included in the statement.

### Extraction Guidelines
- Record the full name of each assessment tool, guide, or scale used (e.g., "AMA Guides to the Evaluation of Permanent Impairment, 5th Edition")
- Note the specific edition or version of any guide referenced
- Identify which body system, condition, or impairment type each tool was used to assess
- Record specific table or chapter references (e.g., "Table 9.4 of the AMA Guides")
- Note the assessor who applied each tool and the date of assessment if documented
- Include any impairment percentages or ratings derived from each tool
- Distinguish between tools used for physical versus psychological impairment
- Record whether tools were mandated by specific regulatory guidelines (e.g., SIRA, WorkCover)', NULL, true, '2026-02-04 23:43:34.7007+00', '2026-02-04 23:43:34.7007+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('63050604-9956-4543-82c3-80a537a43ed4', 'initial_treatment', 'emergency_transport_details', 1, 'What were the emergency transport details following the incident (e.g., ambulance, destination hospital)?', '{"keyword": ["QAS", "NSW Ambulance", "Ambulance Victoria", "SA Ambulance", "St John Ambulance", "RFDS", "Royal Flying Doctor", "CareFlight", "LifeFlight", "HEMS", "eARF", "PCR", "000", "Code 1", "Priority 1", "ED", "A&E", "triage", "GCS", "transported to", "conveyed to", "arrived at hospital"], "semantic": ["ambulance transport", "emergency medical services", "paramedic attendance", "patient transfer", "hospital admission", "emergency department arrival", "pre-hospital care", "first responders", "scene to hospital", "mode of transport", "ambulance arrival time", "transported by ambulance", "conveyed to hospital", "emergency retrieval", "patient conveyance", "trauma centre transfer", "receiving hospital", "destination facility", "ambulance clinical record", "triple zero call", "dispatch time", "response time", "on-scene treatment", "stretcher transport", "emergency admission"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What were the emergency transport details following the incident (e.g., ambulance, destination hospital)?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple ambulance services attended, each is a separate statement. If there were multiple transport legs (e.g., ambulance to local hospital, then helicopter to trauma centre), each transfer is its own statement.

### Extraction Guidelines
- Record the emergency service provider (e.g., QAS, NSW Ambulance, St John Ambulance, RFDS, CareFlight)
- Note the time emergency services were called (triple zero/000 call time)
- Document ambulance dispatch time, arrival time at scene, and departure time from scene
- Extract names or identification numbers of attending paramedics if documented
- Record the priority or urgency code assigned (e.g., Code 1, Priority 1)
- Document the mode of transport (road ambulance, helicopter, fixed-wing aircraft)
- Note any on-scene treatment or interventions provided by paramedics
- Record vital signs and clinical observations documented during transport (including GCS)
- Identify the destination hospital or trauma centre by full name
- Note the time of arrival at the emergency department
- Document triage category assigned upon arrival
- If multiple transport legs occurred, document each separately with times and destinations', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('604bce74-fd3a-446c-8742-f22e901f9b1a', 'initial_treatment', 'initial_hospital_presentation', 2, 'What were the details of the initial hospital presentation including complaints and symptoms reported?', '{"keyword": ["HPI", "PC:", "C/O", "presenting complaint", "chief complaint", "triage category", "triage cat", "ED presentation", "A&E", "emergency department", "on arrival", "presented with", "presents with", "complaining of", "history of presenting complaint", "HOPC", "onset", "duration", "severity", "admitted via", "brought in by ambulance", "self-presented", "GCS", "obs on arrival"], "semantic": ["initial hospital presentation", "presenting complaint", "chief complaint", "symptoms on arrival", "emergency department triage", "patient history on admission", "reason for presentation", "clinical presentation", "admission symptoms", "initial assessment findings", "triage assessment", "patient reported symptoms", "onset of symptoms", "history of presenting illness", "emergency admission", "first medical contact", "presenting problem", "initial clinical findings", "vital signs on presentation", "patient complaints at admission", "mechanism of injury", "how injury occurred", "pain reported", "neurological symptoms", "physical examination findings"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What were the details of the initial hospital presentation including complaints and symptoms reported?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if the patient reported multiple symptoms, each symptom is a separate statement. If there are multiple vital sign readings, each is its own statement.

### Extraction Guidelines
- Record the exact date and time of presentation to hospital
- Document the mode of arrival (ambulance, self-presented, transferred from another facility)
- Extract the presenting complaint or chief complaint verbatim where possible
- Record each symptom reported by the patient as a separate fact
- Document the reported onset, duration, and severity of symptoms
- Extract mechanism of injury or precipitating events if documented
- Record triage category and any triage notes
- Document vital signs on arrival (blood pressure, heart rate, respiratory rate, temperature, oxygen saturation, GCS)
- Extract initial physical examination findings relevant to the presentation
- Note who provided the history (patient, family member, ambulance crew)
- Record any relevant collateral history from accompanying persons', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('613d02af-4b2f-44b0-ae54-910b4851f2fd', 'initial_treatment', 'initial_clinical_findings', 3, 'What were the initial clinical findings on examination at hospital presentation?', '{"keyword": ["O/E", "on examination", "examination revealed", "clinical findings", "presenting complaint", "on arrival", "on presentation", "initial assessment", "ED assessment", "triage notes", "GCS", "vital obs", "observations on admission", "PEARL", "NAD", "nil acute", "unremarkable"], "semantic": ["initial examination findings", "clinical assessment on arrival", "presenting physical examination", "emergency department assessment", "admission examination", "vital signs on presentation", "neurological examination findings", "physical findings at triage", "clinical observations on arrival", "examination upon admission", "presenting clinical signs", "initial patient assessment", "hospital presentation findings", "emergency triage assessment", "primary survey findings", "secondary survey examination", "clinical status on arrival", "objective findings on examination", "systems review findings", "cardiovascular respiratory examination", "abdominal examination findings", "musculoskeletal assessment", "Glasgow Coma Scale on arrival", "pupil reaction findings", "motor sensory examination"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What were the initial clinical findings on examination at hospital presentation?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple vital signs are recorded, each should be a separate statement. If multiple body systems were examined, findings from each system should be individual statements.

### Extraction Guidelines
- Record each vital sign separately (blood pressure, heart rate, respiratory rate, temperature, oxygen saturation, GCS)
- Document findings for each body system examined (cardiovascular, respiratory, abdominal, neurological, musculoskeletal, skin)
- Note both positive findings (abnormalities detected) and pertinent negative findings (normal findings specifically documented)
- Include the patient''s general appearance and level of consciousness
- Capture any pain scores or symptom severity assessments documented
- Record the date, time, and location of the examination where documented
- Distinguish between triage assessment and full admission examination if both are documented
- Note the examining clinician''s name and designation if recorded', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('60cfd64c-759f-4eb1-b46a-db152ca7b07b', 'initial_treatment', 'initial_imaging_performed', 4, 'What imaging was performed during the initial hospital attendance?', '{"keyword": ["XR", "CT", "MRI", "USS", "CXR", "AXR", "CTPA", "CT brain", "CT head", "plain film", "contrast", "non-contrast", "FAST scan", "on arrival", "at presentation", "initial attendance", "first attendance", "ED imaging", "radiology request"], "semantic": ["initial imaging studies", "diagnostic radiology", "emergency department scans", "first presentation investigations", "admission imaging workup", "radiological examination", "diagnostic imaging performed", "X-ray findings", "CT scan results", "MRI examination", "ultrasound investigation", "medical imaging report", "radiology report", "initial hospital assessment", "emergency imaging", "trauma series", "diagnostic workup on arrival", "imaging on presentation", "radiographer findings", "nuclear medicine scan"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What imaging was performed during the initial hospital attendance?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple imaging studies were performed, each should be a separate statement. If imaging findings are reported, each distinct finding should be its own statement.

### Extraction Guidelines
- Record each imaging modality performed as a separate statement (e.g., CT head, chest X-ray, abdominal ultrasound)
- Include the date and time of imaging if documented
- Note the body region or area imaged
- Record whether contrast was administered
- Include the requesting clinician or department if documented
- Document key findings or impressions from each imaging study as separate statements
- Distinguish between imaging performed at initial attendance versus subsequent imaging
- Note if imaging was reported as normal, abnormal, or if specific pathology was identified
- Record the reporting radiologist''s name if documented
- Include any urgent or significant findings that were communicated', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('352de06d-2992-46aa-bd30-e9cb81b73c7c', 'initial_treatment', 'initial_imaging_results', 5, 'What were the results of the initial imaging, specifically musculoskeletal findings?', '{"keyword": ["X-ray", "MRI", "CT scan", "ultrasound", "IMPRESSION:", "FINDINGS:", "REPORT:", "no fracture", "fracture noted", "disc bulge", "disc protrusion", "osteophyte", "degenerative changes", "soft tissue swelling", "NAD", "no acute bony injury", "joint effusion", "ligamentous injury", "bone scan", "SPECT"], "semantic": ["initial imaging results", "first radiological examination", "musculoskeletal imaging findings", "X-ray results bones joints", "MRI findings spine extremities", "CT scan musculoskeletal", "skeletal abnormalities detected", "bone and joint assessment", "orthopaedic imaging", "radiographic examination", "fracture identification", "soft tissue injury imaging", "ligament tendon imaging", "spinal imaging findings", "joint space assessment", "degenerative changes noted", "disc pathology imaging", "bone density findings", "initial diagnostic imaging", "presenting radiology results", "emergency department imaging", "trauma imaging assessment"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What were the results of the initial imaging, specifically musculoskeletal findings?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple body regions were imaged, each region''s findings should be a separate statement. If there are multiple abnormalities identified, each abnormality is its own statement.

### Extraction Guidelines
- Record the date of each imaging study and the body part(s) examined
- Note the imaging modality used (X-ray, MRI, CT, ultrasound, bone scan, etc.)
- Extract each specific finding separately (e.g., each fracture, each disc abnormality, each degenerative change)
- Include both positive findings (abnormalities detected) and relevant negative findings (e.g., "no fracture identified")
- Capture the anatomical location precisely as documented (e.g., "L4/5 disc" not just "lumbar spine")
- Note any comparison to prior imaging if mentioned
- Record the reporting radiologist''s name if provided
- Distinguish between acute/recent findings and pre-existing/chronic changes
- Include severity descriptors where documented (e.g., "mild," "moderate," "severe")', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('2c9b86f9-dc82-4075-8a0e-b579b200d7de', 'initial_treatment', 'hospital_discharge_date', 10, 'What was the date of discharge from hospital?', '{"keyword": ["Date of Separation", "Separation Date", "D/C date", "Discharged:", "DISCHARGE SUMMARY", "Date of Discharge:", "Admitted:", "Discharged:", "LOS:", "ALOS"], "semantic": ["discharge date", "date of discharge", "discharged from hospital", "patient discharge summary", "hospital separation", "left hospital", "released from care", "end of admission", "discharge planning", "hospital departure", "inpatient discharge", "discharge destination", "discharged home", "transferred to rehabilitation", "separation date", "admission and discharge dates", "length of stay", "hospital admission summary", "discharge instructions", "patient went home"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What was the date of discharge from hospital?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if the patient had multiple hospital admissions, each discharge date should be recorded as a separate statement. If discharge dates from different facilities are found, each is its own statement.

### Extraction Guidelines
- Record each hospital discharge date as a separate fact, including the name of the hospital or facility when available
- Include the discharge destination if documented (e.g., home, rehabilitation facility, nursing home, another hospital)
- Note the corresponding admission date when it appears alongside the discharge date to provide context
- Distinguish between planned discharges and discharges against medical advice if documented
- For transfers between facilities, capture both the discharge from the originating facility and admission to the receiving facility as separate facts
- Include length of stay information when explicitly stated
- Pay attention to discharge summaries, separation summaries, and hospital admission summaries as primary sources
- Be alert to different date formats (DD/MM/YYYY, MM/DD/YYYY, written dates) and record dates in a consistent format', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('05449c01-52a9-40ae-867e-b463ad6866fb', 'initial_treatment', 'discharge_instructions', 11, 'What were the discharge instructions and medications prescribed at discharge?', '{"keyword": ["DISCHARGE MEDICATIONS", "MEDICATIONS ON DISCHARGE", "D/C meds", "TTA", "TTOs", "take-home medications", "Discharge Summary", "PLAN ON DISCHARGE", "Instructions for Patient", "PBS", "S8", "Schedule 8", "PRN", "mane", "nocte", "bd", "tds", "qid", "Follow-up", "Review by GP", "Outpatient appointment"], "semantic": ["discharge instructions", "discharge medications", "medications on discharge", "discharge summary", "patient discharge plan", "take home medications", "prescribed medications at discharge", "discharge planning", "post-discharge care instructions", "home care instructions", "follow up instructions", "medication list on leaving hospital", "discharge advice", "patient education at discharge", "wound care instructions", "activity restrictions after discharge", "warning signs to watch for", "when to seek medical attention", "outpatient medications", "scripts on discharge", "pharmacy discharge", "medication reconciliation", "discharge letter", "GP discharge summary", "transfer of care", "continuing medications", "new medications started", "ceased medications", "dosage instructions", "Webster pack", "blister pack medications"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What were the discharge instructions and medications prescribed at discharge?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. Each medication should be a separate statement including drug name, dose, frequency, and route where documented. Each discharge instruction (e.g., wound care, activity restriction, follow-up appointment) should be its own statement.

### Extraction Guidelines
- Record each discharge medication as a separate statement, including the medication name, dose, frequency, route of administration, and indication if documented
- Distinguish between new medications commenced during admission, continuing pre-admission medications, and ceased medications
- Note any changes to pre-admission medication doses or frequencies
- Document specific follow-up appointments including specialty, timeframe, and location where provided
- Extract wound care instructions verbatim where possible, including dressing type and frequency of changes
- Record activity restrictions with specific limitations (e.g., weight-bearing status, lifting restrictions, driving restrictions)
- Document warning signs patients were advised to watch for and when to seek medical attention
- Note any referrals made to community services, allied health, or outpatient clinics
- Record the date of discharge and discharging clinician where documented
- Identify if medications were supplied (TTA/TTO) versus scripts provided for dispensing', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('246a2e12-2fa5-4ee6-8e7f-2acdc84ee3cb', 'initial_treatment', 'hospital_outpatient_reviews', 12, 'What hospital outpatient reviews occurred, including complaints, examination findings, and treatment plans?', '{"keyword": ["OPD", "outpatients", "clinic review", "C/O", "O/E", "Dx", "Ix", "Rx", "plan", "impression", "NAD", "review in", "follow up", "F/U", "return visit", "seen in clinic", "attended clinic"], "semantic": ["outpatient clinic visit", "outpatient department review", "clinic appointment", "follow-up consultation", "specialist outpatient review", "ambulatory care visit", "presenting complaint", "chief complaint", "history of presenting illness", "patient symptoms", "clinical examination", "physical examination findings", "objective findings", "clinical assessment", "diagnosis", "impression", "management plan", "treatment recommendations", "plan of care", "referral to specialist", "medication prescribed", "investigations ordered", "return appointment", "discharge from clinic", "outpatient physiotherapy", "outpatient rehabilitation", "day hospital attendance", "fracture clinic review", "orthopaedic outpatients", "pain clinic consultation", "neurology clinic", "rheumatology review"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What hospital outpatient reviews occurred, including complaints, examination findings, and treatment plans?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. Each outpatient visit should generate multiple statements covering the date, clinic type, presenting complaint, examination findings, diagnosis, and management plan separately.

### Extraction Guidelines
- Record each outpatient attendance as a separate fact, including the date, clinic name, and treating clinician where documented
- Extract presenting complaints verbatim, noting the patient''s reported symptoms and their duration
- Document examination findings separately, including both positive findings and relevant negative findings (e.g., "NAD" or "no focal neurology")
- Record diagnoses and clinical impressions as stated by the treating clinician
- Extract each element of the management plan separately: medications prescribed, investigations ordered, referrals made, and follow-up arrangements
- Note the specialty clinic attended (e.g., orthopaedic, neurology, pain clinic, rheumatology)
- Distinguish between new patient consultations and follow-up reviews
- Record any discharge from clinic care or transfer to another service', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('d1f483cf-7d29-4e0f-ade3-0ad728fca399', 'initial_treatment', 'gp_initial_consultation', 13, 'What were the details of the initial GP consultation including complaints, examination findings, diagnosis, and recommendations?', '{"keyword": ["O/E", "on examination", "Dx", "Rx", "Hx", "PMHx", "C/O", "complaining of", "presents with", "SOAP", "impression", "plan", "NAD", "nil abnormality detected", "referred to", "review in", "follow up", "f/u"], "semantic": ["general practitioner consultation", "GP visit", "initial presentation", "first appointment", "presenting complaint", "chief complaint", "patient history", "symptoms reported", "clinical examination", "physical examination findings", "clinical assessment", "working diagnosis", "provisional diagnosis", "differential diagnosis", "treatment plan", "management recommendations", "referral to specialist", "prescribed medication", "medical advice given", "patient complaints", "subjective findings", "objective findings", "clinical notes", "doctor assessment", "primary care consultation", "family doctor visit", "bulk billing consultation", "Medicare consultation"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What were the details of the initial GP consultation including complaints, examination findings, diagnosis, and recommendations?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if the patient reported multiple complaints, each complaint is a separate statement. If multiple examination findings were documented, each finding is its own statement. If multiple recommendations were made, each is recorded separately.

### Extraction Guidelines
- Identify the earliest/initial GP consultation by date before extracting details
- Clearly distinguish between subjective complaints (what the patient reported) and objective findings (what the doctor observed on examination)
- Record each presenting complaint or symptom as a separate fact with any associated details (duration, severity, location, character)
- Document each examination finding separately, noting the body system or area examined
- Capture all diagnoses, whether described as confirmed, provisional, working, or differential
- Extract each recommendation separately: medications (with dosage if stated), referrals (with specialist type), investigations ordered, lifestyle advice, and follow-up instructions
- Note the date of the consultation and the name of the treating GP if documented
- Preserve medical terminology and abbreviations as written, with clarification where meaning is clear', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('7b937430-5a73-457e-ae1b-fdec0abc1a36', 'initial_treatment', 'gp_follow_up_consultations', 14, 'What GP follow-up consultations occurred, including complaints, examination findings, diagnosis, and treatment provided?', '{"keyword": ["O/E", "on examination", "Dx", "Rx", "Tx", "c/o", "complaining of", "presents with", "reviewed today", "seen today", "follow up", "f/u", "review", "NAD", "nil acute", "impression", "plan", "script", "referred to", "WorkCover", "medical certificate", "fit note"], "semantic": ["GP follow-up consultation", "general practitioner review", "follow-up appointment", "subsequent medical consultation", "return visit to doctor", "patient presenting complaints", "chief complaint", "symptoms reported", "clinical examination findings", "physical examination", "objective findings on examination", "clinical assessment", "diagnosis made", "differential diagnosis", "working diagnosis", "treatment plan", "management plan", "medications prescribed", "therapy recommended", "referral to specialist", "progress notes", "clinical notes", "patient history review", "ongoing management", "condition monitoring", "review appointment", "medical certificate issued", "fit for work assessment", "treatment response", "patient improvement", "continuing symptoms"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What GP follow-up consultations occurred, including complaints, examination findings, diagnosis, and treatment provided?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. Each consultation date, complaint, examination finding, diagnosis, and treatment should be recorded as separate statements.

### Extraction Guidelines
- Record each GP follow-up consultation as a separate fact, including the date, treating doctor''s name, and practice where documented
- Extract presenting complaints verbatim where possible, noting the patient''s reported symptoms for each visit
- Document examination findings separately, including vital signs, physical findings, and clinical observations
- Record each diagnosis or clinical impression as stated, distinguishing between confirmed diagnoses and provisional/working diagnoses
- Extract all treatments including medication names, dosages, frequencies, and durations prescribed
- Note all referrals made, including the specialty and reason for referral
- Document any medical certificates issued, including the period of unfitness and capacity assessment
- Distinguish between follow-up consultations and initial presentations where context allows
- Record any noted changes in condition, treatment response, or symptom progression
- Include WorkCover or insurance-related consultations with their specific purpose noted', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('ba288871-c1e7-4ca5-9490-22f0734791d3', 'initial_treatment', 'specialist_initial_consultation', 15, 'What were the details of initial specialist consultations including complaints, examination findings, diagnosis, and recommendations?', '{"keyword": ["O/E", "C/O", "Dx:", "Ix:", "Rx:", "HPI", "PMHx", "thank you for referring", "I reviewed", "I assessed", "seen in consultation", "referred by Dr", "consultation report", "specialist report", "rooms consultation", "new patient", "impression:", "plan:", "recommendations:", "diagnosis:", "examination:", "findings:"], "semantic": ["specialist consultation", "initial assessment", "referral appointment", "presenting complaint", "chief complaint", "history of presenting illness", "clinical examination", "physical examination findings", "clinical impression", "working diagnosis", "differential diagnosis", "treatment recommendations", "management plan", "specialist opinion", "consultant review", "first consultation", "new patient assessment", "examination revealed", "on examination", "objective findings", "subjective complaints", "patient reports", "symptoms described", "clinical findings", "specialist referral", "outpatient consultation", "private rooms consultation", "orthopaedic surgeon review", "neurosurgeon assessment", "pain specialist consultation", "recommended treatment", "advised to proceed with", "impression and plan", "assessment and recommendations"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What were the details of initial specialist consultations including complaints, examination findings, diagnosis, and recommendations?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if the patient saw multiple specialists, each consultation should generate separate statements for complaints, findings, diagnoses, and recommendations.

### Extraction Guidelines
- Record the date, specialist name, and specialty for each consultation
- Document presenting complaints using the patient''s reported symptoms and the specialist''s characterisation
- Extract all examination findings including positive and negative findings, measurements, and observations
- Record diagnoses exactly as stated, distinguishing between confirmed diagnoses, working diagnoses, and differential diagnoses
- Capture all treatment recommendations including medications, therapies, investigations ordered, and surgical recommendations
- Note any referrals to other specialists made during the consultation
- Distinguish between initial/first consultations and follow-up appointments
- Record the referring practitioner''s name when documented
- Include any relevant history taken during the consultation that informed the diagnosis', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('1e482231-4978-4fa5-a099-d5904d7cd16d', 'initial_treatment', 'specialist_follow_up_consultations', 16, 'What specialist follow-up consultations occurred, including complaints, examination findings, and treatment recommendations?', '{"keyword": ["on examination", "O/E", "c/o", "complains of", "referred to", "seen by", "reviewed by", "impression:", "plan:", "recommendation:", "ROM", "SLR", "NAD", "VMO", "tenderness", "F/U", "follow up", "IME", "medicolegal assessment", "independent medical examination"], "semantic": ["specialist consultation", "follow-up appointment", "referral to specialist", "outpatient review", "specialist assessment", "clinical examination findings", "physical examination", "patient complaints", "presenting symptoms", "subjective complaints", "treatment recommendations", "management plan", "specialist opinion", "consultant review", "orthopaedic review", "neurosurgical consultation", "pain specialist assessment", "psychiatric evaluation", "psychological review", "rehabilitation physician", "rheumatology consultation", "neurological examination", "musculoskeletal examination", "range of motion assessment", "clinical impression", "diagnosis and recommendations", "further investigations recommended", "treatment options discussed", "conservative management", "surgical recommendation", "medication review", "therapy referral", "physiotherapy recommendation", "return to work capacity", "functional assessment", "prognosis discussion"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What specialist follow-up consultations occurred, including complaints, examination findings, and treatment recommendations?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. Each consultation date, each complaint reported, each examination finding, and each treatment recommendation should be recorded as separate statements.

### Extraction Guidelines
- Record each specialist consultation as a separate fact, including the specialist type, name (if provided), and date
- Document patient complaints verbatim where possible, noting the date and consulting specialist
- Extract specific examination findings including measurements (e.g., range of motion in degrees), positive and negative signs, and clinical observations
- Record treatment recommendations separately, attributing each to the relevant specialist and date
- Distinguish between routine follow-up consultations and independent medical examinations (IMEs)
- Note the body region or system examined for each clinical finding
- Include any referrals to other specialists arising from consultations
- Document any changes in treatment plan or new diagnoses made at follow-up', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('ce86e417-17f5-4bc0-ad9a-8947ff93a90b', 'initial_treatment', 'diagnostic_imaging_subsequent', 17, 'What subsequent diagnostic imaging was performed, including date, modality, site, and significant musculoskeletal findings?', '{"keyword": ["MRI", "CT", "X-RAY", "ULTRASOUND", "BONE SCAN", "SPECT", "PET", "DEXA", "IMPRESSION:", "FINDINGS:", "CONCLUSION:", "CLINICAL HISTORY:", "COMPARISON:", "TECHNIQUE:", "L4/5", "L5/S1", "C5/6", "ACL", "PCL", "SUPRASPINATUS", "T1 weighted", "T2 weighted", "STIR", "I-MED", "Qscan", "Capital Radiology", "Lake Imaging"], "semantic": ["diagnostic imaging results", "radiology report findings", "follow-up imaging studies", "subsequent MRI scan", "CT scan findings", "X-ray examination results", "ultrasound imaging", "bone scan nuclear medicine", "musculoskeletal imaging", "orthopaedic radiology", "imaging of spine", "joint imaging findings", "fracture imaging", "soft tissue abnormality", "disc herniation MRI", "degenerative changes imaging", "ligament tear findings", "tendon pathology ultrasound", "bone marrow oedema", "cartilage damage findings", "arthritis imaging", "spinal stenosis", "rotator cuff tear", "meniscal tear knee", "radiological impression", "imaging comparison previous", "interval change imaging", "further investigations ordered", "referred for imaging"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What subsequent diagnostic imaging was performed, including date, modality, site, and significant musculoskeletal findings?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. Each imaging study should be recorded separately, and each significant finding from that study should be its own statement.

### Extraction Guidelines
- Record each imaging study as a separate fact, including the date, modality (MRI, CT, X-ray, ultrasound, bone scan, etc.), and anatomical site examined
- Extract each significant positive finding as its own statement, linked to the specific imaging study and date
- Include the imaging provider or facility name where documented
- Note the reporting radiologist''s name if provided
- Capture specific measurements (e.g., disc protrusion size, tear dimensions) exactly as stated
- Record comparisons to prior imaging and any interval changes noted
- Document both positive findings and clinically relevant negative findings (e.g., "no fracture identified")
- Use precise anatomical terminology as stated in the report (e.g., "L4/5 disc" not "lower back disc")
- Include signal characteristics where relevant (e.g., "T2 hyperintensity", "bone marrow oedema on STIR sequences")
- Distinguish between the radiologist''s findings and their clinical impression or conclusion', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('63a86964-19c2-42f1-8113-359554c6d8c3', 'initial_treatment', 'interventional_radiology_procedures', 18, 'What interventional radiology procedures were performed, including date, modality, type of injection, and site?', '{"keyword": ["IR procedure", "C-arm", "fluoroscopic guidance", "CT-guided", "US-guided", "L4/5", "L5/S1", "transforaminal", "interlaminar", "caudal epidural", "Depo-Medrol", "Celestone", "Kenacort", "triamcinolone", "methylprednisolone", "bupivacaine", "ropivacaine", "lignocaine", "Omnipaque", "MBS item", "RFA", "SIJ injection", "medial branch block", "genicular nerve", "platelet rich plasma", "PRP injection"], "semantic": ["interventional radiology procedure", "image-guided intervention", "fluoroscopy guided injection", "CT guided procedure", "ultrasound guided injection", "angiography procedure", "embolization treatment", "spinal injection procedure", "nerve root block", "epidural steroid injection", "facet joint injection", "radiofrequency ablation", "vertebroplasty kyphoplasty", "joint aspiration injection", "bursa injection", "corticosteroid injection", "local anaesthetic injection", "contrast injection", "drainage procedure catheter", "biopsy image guided", "lumbar puncture", "sacroiliac joint injection", "trigger point injection", "pain management procedure", "injection site location", "procedural radiology report", "interventional suite", "day procedure unit", "post-procedure findings"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What interventional radiology procedures were performed, including date, modality, type of injection, and site?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. Each procedure should be documented separately, and if multiple injections were performed at different sites during the same session, each site should be its own statement.

### Extraction Guidelines
- Record each procedure as a separate fact, including the specific date performed
- Document the imaging modality used (e.g., fluoroscopy, CT, ultrasound) for each procedure
- Specify the exact anatomical site and spinal level where applicable (e.g., "left L5/S1 transforaminal")
- Include the type and dose of injectate when documented (e.g., "40mg triamcinolone with 2ml 0.5% bupivacaine")
- Note the proceduralist''s name and facility when available
- Record any documented complications or immediate post-procedure findings
- Distinguish between diagnostic and therapeutic procedures
- For repeat procedures at the same site, document each occurrence separately with its date
- Include any documented response to previous procedures if mentioned in subsequent procedure notes', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('08b3e948-f48a-4e98-bb93-012358b0e62f', 'initial_treatment', 'allied_health_treatment_commencement', 19, 'When did allied health treatment (physiotherapy, osteopathy, chiropractic, etc.) commence and what were the initial complaints?', '{"keyword": ["S/O", "Hx", "C/O", "Subjective:", "Initial Assessment", "New Patient", "date of first consultation", "EPC", "Enhanced Primary Care", "CDM", "Chronic Disease Management", "GP referral", "HICAPS", "TAC", "WorkCover", "DVA", "physio", "chiro", "osteo"], "semantic": ["allied health treatment commenced", "physiotherapy initial consultation", "chiropractic first visit", "osteopathy treatment began", "presenting complaints at first appointment", "initial assessment findings", "reason for referral allied health", "first physiotherapy session", "treatment history commencement", "manual therapy started", "rehabilitation program initiated", "patient presented with complaints", "chief complaints at presentation", "symptoms at initial consultation", "date of first treatment", "referred for physiotherapy", "exercise physiology assessment", "myotherapy initial appointment", "remedial massage commenced", "podiatry first consultation", "subjective history initial visit", "onset of treatment", "conservative management began"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
When did allied health treatment (physiotherapy, osteopathy, chiropractic, etc.) commence and what were the initial complaints?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if the claimant attended multiple allied health practitioners, each practitioner''s commencement date and initial complaints should be separate statements. If there were multiple presenting complaints at a single consultation, each significant complaint warrants its own statement.

### Extraction Guidelines
- Record the exact date of the first consultation with each allied health discipline separately
- Identify the specific practitioner type (physiotherapist, chiropractor, osteopath, etc.) and their name if documented
- Extract all presenting complaints, symptoms, and reported pain locations from initial assessments
- Note the referral source (e.g., GP referral under EPC/CDM plan, self-referral, insurer referral)
- Capture any mechanism of injury or incident details recorded in the subjective history
- Document the body regions treated and initial objective findings where relevant
- Identify the funding source if specified (Medicare, TAC, WorkCover, DVA, private)
- Distinguish between pre-existing treatment history and treatment related to the subject incident', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('27dd5ba9-b521-4792-877f-66bf9e137456', 'initial_treatment', 'allied_health_focus_areas', 20, 'What were the focus areas of allied health treatment?', '{"keyword": ["GOALS:", "Treatment Focus", "Areas of Focus", "Therapy Goals", "Short Term Goals", "Long Term Goals", "STG", "LTG", "NDIS goals", "Allied Health Report", "Progress Notes", "Initial Assessment", "OT", "PT", "EP", "ADLs"], "semantic": ["allied health treatment", "physiotherapy treatment goals", "occupational therapy intervention", "speech pathology therapy", "exercise physiology program", "psychology treatment focus", "rehabilitation objectives", "therapy treatment plan", "functional goals", "treatment priorities", "therapeutic intervention areas", "multidisciplinary treatment", "allied health assessment findings", "therapy recommendations", "rehabilitation focus", "treatment targets", "clinical reasoning", "patient-centred goals", "functional restoration", "return to work rehabilitation", "activities of daily living training", "mobility and strengthening", "pain management therapy", "cognitive rehabilitation", "psychosocial intervention"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What were the focus areas of allied health treatment?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if physiotherapy focused on three different areas, each focus area is a separate statement. If multiple disciplines set different goals, each goal is its own statement.

### Extraction Guidelines
- Identify each allied health discipline involved and their specific treatment focus areas
- Extract both short-term goals (STG) and long-term goals (LTG) as separate statements
- Document functional goals related to activities of daily living, mobility, work, or community participation
- Note specific therapeutic interventions and their intended outcomes
- Capture any NDIS-related goals or funded support objectives
- Record measurable targets such as range of motion, strength, endurance, or functional independence levels
- Include psychosocial goals addressing mood, coping, adjustment, or cognitive function
- Document return-to-work objectives and vocational rehabilitation focus areas
- Note any changes in treatment focus over time, with relevant dates', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('c93650b1-7079-4ae1-9f4e-44f1689fef59', 'initial_treatment', 'allied_health_initial_assessment', 21, 'What were the findings of the initial allied health assessment?', '{"keyword": ["Allied Health", "AHA", "initial assessment", "physiotherapist", "occupational therapist", "speech pathologist", "OT assessment", "PT assessment", "AHPRA", "FIM score", "Barthel Index", "COPM", "functional independence", "ROM", "MMT", "manual muscle testing"], "semantic": ["allied health assessment", "initial assessment findings", "physiotherapy evaluation", "occupational therapy assessment", "speech pathology review", "psychology assessment", "social work evaluation", "dietitian assessment", "exercise physiology review", "functional assessment", "baseline assessment", "rehabilitation assessment", "multidisciplinary assessment", "clinical findings", "treatment recommendations", "functional capacity", "range of motion assessment", "mobility assessment", "activities of daily living", "ADL assessment", "cognitive assessment", "swallowing assessment", "nutritional assessment", "psychosocial assessment", "initial consultation", "presenting problems", "clinical observations", "assessment outcomes", "therapy goals", "treatment plan"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What were the findings of the initial allied health assessment?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple allied health disciplines conducted assessments, each discipline''s findings should be separate statements. If standardised assessment scores were recorded, each score is its own statement.

### Extraction Guidelines
- Identify the specific allied health discipline conducting each assessment (e.g., physiotherapy, occupational therapy, speech pathology)
- Record the date of each initial assessment and the name/credentials of the assessing clinician
- Extract all standardised assessment scores with their full names (e.g., FIM score, Barthel Index, COPM scores, Berg Balance Scale)
- Document specific functional deficits identified (mobility, transfers, self-care, communication, swallowing, cognition)
- Record objective measurements such as range of motion, muscle strength grades, gait parameters, and endurance measures
- Note baseline status for activities of daily living and instrumental activities of daily living
- Extract any identified risks (falls risk, aspiration risk, skin integrity concerns)
- Document initial therapy goals and recommended treatment frequency
- Include equipment or assistive device recommendations
- Record any referrals to other services recommended as a result of the assessment', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('ff6672bd-611d-4ee7-891d-9aaa82494b3a', 'initial_treatment', 'allied_health_treatment_summary', 22, 'What allied health treatment was provided and what were the trends in recovery?', '{"keyword": ["physio", "OT", "EP", "AHPRA", "Medicare allied health", "EPC referral", "chronic disease management plan", "DVA allied health", "WorkCover treatment", "CTP treatment", "ROM", "ADLs", "TENS", "dry needling", "soft tissue massage", "joint mobilisation", "graded return to work", "FCE", "functional capacity evaluation"], "semantic": ["allied health treatment", "physiotherapy sessions", "occupational therapy", "exercise physiology", "rehabilitation program", "chiropractic treatment", "osteopathy treatment", "psychology sessions", "speech pathology", "podiatry treatment", "recovery progress", "functional improvement", "treatment outcomes", "clinical progress notes", "therapy goals achieved", "range of motion improvement", "strength gains", "pain reduction over time", "return to function", "discharge summary", "treatment frequency", "rehabilitation milestones", "functional capacity improvement", "activities of daily living", "work conditioning program", "hydrotherapy pool therapy", "manual therapy", "therapeutic exercises", "home exercise program compliance", "treatment response", "prognosis for recovery"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What allied health treatment was provided and what were the trends in recovery?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if the claimant attended physiotherapy and occupational therapy, each discipline is a separate statement. If there are multiple treatment sessions, outcome measures, or recovery milestones, each is its own statement.

### Extraction Guidelines
- Record each allied health discipline separately with the treating practitioner''s name and practice where available
- Document treatment frequency and duration (e.g., "twice weekly for 12 weeks")
- Capture specific interventions used (e.g., dry needling, joint mobilisation, hydrotherapy)
- Extract objective measurements showing trends (e.g., ROM measurements, strength scores, pain scales at different dates)
- Note functional improvements or deterioration in ADLs, work capacity, or specific activities
- Record discharge summaries and reasons for cessation of treatment
- Document compliance with home exercise programs and self-management strategies
- Capture therapist opinions on prognosis and expected recovery trajectory
- Note any plateaus in recovery or failure to progress as expected', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('9e107880-a770-46a2-a2fc-980a8508f0b4', 'initial_treatment', 'allied_health_treatment_changes', 23, 'Were there any changes in allied health treatment focus or patient complaints over time?', '{"keyword": ["S/O/A/P", "SOAP notes", "Subjective:", "c/o", "complains of", "Rx plan", "treatment goals", "progress notes", "review date", "reassessment", "initial assessment", "subsequent review", "now reports", "previously reported", "compared to previous", "since last visit"], "semantic": ["allied health treatment progression", "physiotherapy goals changed", "occupational therapy focus shift", "treatment plan modification", "therapy objectives updated", "rehabilitation progress notes", "patient reported symptoms evolution", "presenting complaints changed", "functional improvement over time", "treatment approach adjusted", "clinical findings progression", "subjective complaints history", "therapy intervention changes", "patient concerns developed", "new symptoms reported", "condition deterioration improvement", "exercise program modified", "manual therapy focus", "pain complaints changed", "functional limitations progression", "treatment frequency adjusted", "discharge planning goals", "psychology treatment focus", "speech pathology objectives", "exercise physiology program changes"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
Were there any changes in allied health treatment focus or patient complaints over time?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if treatment focus changed on multiple occasions, each change is a separate statement. If complaints evolved at different timepoints, each evolution is its own statement.

### Extraction Guidelines
- Document changes chronologically, specifying the date or timeframe of each change
- Identify the allied health discipline (e.g., physiotherapy, occupational therapy, psychology) for each finding
- Distinguish between changes in patient-reported complaints (subjective) and clinician-observed findings (objective)
- Note specific symptoms, body regions, or functional areas that changed
- Capture the direction of change (improved, worsened, new onset, resolved)
- Record any stated reasons for treatment plan modifications
- Include baseline presentations from initial assessments to establish comparison points
- Document changes in treatment frequency, modalities, or therapeutic techniques
- Note any discharge or transition planning changes', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('b28ca004-7791-402a-83d9-de9a3768330d', 'initial_treatment', 'treatment_plan_changes', 24, 'What changes occurred in the treatment plan over the course of care?', '{"keyword": ["plan changed", "plan modified", "treatment altered", "commenced on", "ceased", "discontinued", "switched to", "changed from", "increased dose", "reduced dose", "now recommending", "revised plan", "new plan", "in light of", "given the above", "trial of", "step up", "step down"], "semantic": ["treatment plan modification", "change in management", "revised treatment approach", "adjusted therapy", "updated care plan", "treatment progression", "medication changes", "dose adjustment", "switched medications", "escalation of treatment", "de-escalation of care", "conservative management changed to surgical", "treatment response assessment", "clinical review and modification", "altered course of treatment", "therapy discontinued", "new treatment commenced", "referral for different treatment", "multidisciplinary team review", "treatment goals revised", "failed conservative management", "surgical intervention recommended", "rehabilitation program modified", "physiotherapy regime changed", "pain management adjustment", "specialist opinion sought", "second opinion treatment change", "complications requiring treatment change", "adverse reaction treatment modification", "patient request for different treatment"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What changes occurred in the treatment plan over the course of care?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if a medication was changed on one date and then changed again on another date, each change is a separate statement. If multiple treatments were modified at the same consultation, each modification is its own statement.

### Extraction Guidelines
- Document each treatment change chronologically with the specific date when the change occurred
- Identify the treating clinician who made or recommended each change
- Specify what the previous treatment was and what it was changed to
- Note the clinical rationale for each change (e.g., inadequate response, adverse effects, disease progression, patient preference)
- Capture dose modifications with exact dosages where documented (e.g., "increased from 10mg to 20mg daily")
- Record transitions between treatment modalities (e.g., conservative to surgical, active treatment to palliative)
- Include discontinued treatments and the reason for cessation
- Document any treatments that were trialled and subsequently abandoned
- Note changes arising from specialist referrals or multidisciplinary team decisions', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('a66ba639-a1a7-4924-89c7-04a15b1ed564', 'initial_treatment', 'referrals_made', 25, 'What referrals were made for musculoskeletal conditions?', '{"keyword": ["refer to orthopaedic", "referred to physiotherapy", "MSK", "R/V ortho", "for physio", "rheumatology r/f", "ortho review", "PT referral", "referred to Dr", "sports physician", "pain clinic"], "semantic": ["referral to specialist", "orthopaedic consultation", "physiotherapy referral", "musculoskeletal assessment", "referred for imaging", "sports medicine referral", "rheumatology consultation", "pain management referral", "rehabilitation referral", "specialist opinion sought", "bone and joint condition", "referred to allied health", "chiropractic referral", "osteopath referral", "exercise physiology referral", "spinal surgeon consultation", "hand therapy referral", "podiatry referral", "musculoskeletal injury management", "referred for further investigation", "outpatient clinic referral"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What referrals were made for musculoskeletal conditions?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct referral should be its own object in the facts array. For example, if a patient was referred to both an orthopaedic surgeon and a physiotherapist, each referral is a separate statement. If multiple referrals were made on different dates or to different practitioners, each is its own statement.

### Extraction Guidelines
- Capture the date of each referral when documented
- Record the name and specialty of the practitioner or service referred to
- Note the referring clinician''s name when available
- Include the specific musculoskeletal condition or body region prompting the referral
- Document the stated purpose of the referral (e.g., assessment, surgical opinion, conservative management, imaging)
- Record whether the referral was routine, urgent, or expedited
- Note any outcomes of referrals if documented (e.g., appointment attended, recommendations made)
- Include referrals for imaging studies related to musculoskeletal conditions (X-ray, MRI, CT, ultrasound)
- Capture referrals to multidisciplinary pain clinics or rehabilitation programs', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('c4a24974-1b3b-440a-9637-786b077ef800', 'initial_treatment', 'medications_significant', 26, 'What significant medications were prescribed that reflect changes in treatment approach or signal severity?', '{"keyword": ["PBS", "S8", "S4", "PRN", "OxyContin", "Endone", "Targin", "Lyrica", "pregabalin", "gabapentin", "duloxetine", "Cymbalta", "amitriptyline", "tramadol", "buprenorphine", "Norspan", "fentanyl", "morphine", "codeine", "diazepam", "temazepam", "authority required", "medication chart", "drug chart", "Rx", "mitte", "repeats"], "semantic": ["medication changes", "new prescription", "treatment escalation", "drug therapy modification", "pharmaceutical intervention", "medication commenced", "started on medication", "changed to stronger medication", "opioid prescription", "narcotic analgesics", "antidepressant medication", "psychiatric medication", "pain management medication", "breakthrough pain treatment", "medication review", "dose increase", "treatment intensification", "specialist prescribed", "failed conservative treatment", "refractory to treatment", "medication trial", "polypharmacy", "long-term medication", "chronic pain medication", "controlled substance", "S8 medication", "authority prescription", "medication side effects", "adverse drug reaction", "therapeutic drug monitoring"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What significant medications were prescribed that reflect changes in treatment approach or signal severity?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple medications were prescribed on different dates, each prescription is a separate statement. If dosages were increased over time, each change is its own statement.

### Extraction Guidelines
- Record the specific medication name (both brand and generic where available), dosage, frequency, and date prescribed
- Note the prescribing clinician and their specialty where documented
- Identify the clinical indication or reason for the prescription
- Document any escalation from simple analgesics to opioids or from short-acting to long-acting formulations
- Note transitions from PRN (as needed) to regular scheduled dosing
- Record any authority or PBS streamlined prescriptions as these indicate chronic or severe conditions
- Capture medication cessations due to inefficacy or side effects, as these inform treatment trajectory
- Document any specialist recommendations for medication changes
- Note polypharmacy patterns where multiple medications are prescribed concurrently for the same condition', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('04f22118-f2f3-4e5e-b98e-ed0b926e77ce', 'initial_treatment', 'conservative_management', 27, 'What conservative management was recommended or implemented for injuries?', '{"keyword": ["conservative management", "non-operative", "non-surgical", "physio", "NSAIDs", "paracetamol", "ibuprofen", "Voltaren", "Panadol Osteo", "TENS", "cortisone injection", "steroid injection", "wait and see", "review in", "continue current management"], "semantic": ["conservative treatment", "non-surgical management", "non-operative treatment", "activity modification", "rest and ice", "physical therapy recommendation", "physiotherapy referral", "home exercise program", "pain management without surgery", "watchful waiting", "supportive care", "symptomatic treatment", "medication management", "anti-inflammatory treatment", "analgesia prescribed", "splinting and immobilisation", "bracing recommended", "rehabilitation program", "gradual return to activity", "weight bearing restrictions", "lifestyle modifications", "heat and cold therapy", "RICE protocol", "manual therapy", "massage therapy", "hydrotherapy", "occupational therapy", "ergonomic advice", "postural correction", "stretching exercises", "strengthening program", "avoid surgery", "trial of conservative care", "initial management plan"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What conservative management was recommended or implemented for injuries?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple medications were prescribed, each medication is a separate statement. If physiotherapy was recommended on different dates or by different practitioners, each instance is its own statement.

### Extraction Guidelines
- Record each specific medication prescribed, including dosage and frequency where documented
- Note the prescribing or recommending clinician and the date for each intervention
- Capture specific physiotherapy or exercise programs with details of frequency and duration
- Document any braces, splints, supports, or assistive devices recommended
- Include activity restrictions such as weight-bearing limitations or work modifications
- Record injection therapies (cortisone, steroid) with anatomical location and date
- Note any recommendations for ongoing conservative management versus surgical referral
- Capture the clinical rationale for conservative management where stated
- Document the response to conservative treatment where recorded', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('711465dd-b3eb-4f80-8b57-0555b623329c', 'initial_treatment', 'fracture_details', 28, 'What were the specific details of any fractures including bone names, fracture patterns, and anatomical locations?', '{"keyword": ["# fracture", "#NOF", "neck of femur", "Colles fracture", "Smith fracture", "Weber", "Salter-Harris", "AO classification", "Garden classification", "undisplaced", "minimally displaced", "angulated", "segmental", "butterfly fragment", "cortical breach", "trabecular", "L1", "L2", "L3", "L4", "L5", "C1", "C2", "C3", "C4", "C5", "C6", "C7", "T1", "T2", "T12", "# ribs", "# pelvis", "# tibia", "# fibula", "# radius", "# ulna", "# humerus", "# clavicle", "# scaphoid", "# ankle", "# wrist"], "semantic": ["fracture diagnosis", "broken bone", "bone injury", "fracture type and location", "comminuted fracture", "displaced fracture", "non-displaced fracture", "spiral fracture", "transverse fracture", "oblique fracture", "compound fracture", "open fracture", "closed fracture", "hairline fracture", "stress fracture", "avulsion fracture", "compression fracture", "pathological fracture", "fracture pattern description", "skeletal injury", "bony injury", "fracture site", "X-ray findings fracture", "CT scan bone", "radiological findings", "orthopaedic assessment", "fracture management", "bone healing", "callus formation", "fracture fixation", "ORIF open reduction internal fixation", "anatomical location of injury", "proximal fracture", "distal fracture", "midshaft fracture", "intra-articular fracture", "metaphyseal fracture", "diaphyseal fracture"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What were the specific details of any fractures including bone names, fracture patterns, and anatomical locations?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple fractures are documented, each fracture should be a separate statement. If a single fracture has multiple characteristics (bone name, pattern, location, classification), these may be combined into one comprehensive statement for that fracture.

### Extraction Guidelines
- Document the specific bone(s) fractured using correct anatomical terminology (e.g., "left distal radius" not just "wrist")
- Record the fracture pattern exactly as described (e.g., comminuted, transverse, oblique, spiral, segmental)
- Note displacement status and degree if documented (e.g., "displaced by 5mm", "minimally displaced", "undisplaced")
- Include any classification systems referenced (e.g., "Garden Grade III", "Weber B", "Salter-Harris Type II", "AO 31-A2")
- Specify the anatomical location on the bone (e.g., proximal, midshaft, distal, metaphyseal, diaphyseal, intra-articular)
- Document whether the fracture is open/compound or closed
- Record any associated features such as angulation, shortening, butterfly fragments, or cortical breach
- Note the imaging modality that identified the fracture (e.g., X-ray, CT scan, MRI)
- Include the date of diagnosis or imaging when available
- For spinal fractures, document the specific vertebral level(s) involved
- For rib fractures, document which ribs and whether anterior, lateral, or posterior', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('10d79988-a36f-4fba-ace6-3d1d457c852a', 'initial_treatment', 'soft_tissue_injuries', 29, 'What soft tissue injuries were identified (e.g., tendon tears, ligament injuries, bursitis)?', '{"keyword": ["ACL", "PCL", "MCL", "LCL", "ATFL", "rotator cuff", "supraspinatus", "infraspinatus", "subscapularis", "Achilles", "plantar fasciitis", "de Quervain", "TFCC", "SLAP tear", "Grade I", "Grade II", "Grade III", "partial tear", "complete tear", "high signal", "oedema", "edema"], "semantic": ["soft tissue injury", "tendon tear", "tendon rupture", "ligament injury", "ligament sprain", "ligament tear", "bursitis", "muscle strain", "muscle tear", "rotator cuff injury", "ACL injury", "meniscal tear", "cartilage damage", "tendinopathy", "tendinitis", "fascia injury", "myofascial pain", "contusion", "haematoma", "soft tissue swelling", "joint effusion", "synovitis", "capsular injury", "labral tear", "ATFL injury", "medial collateral ligament", "lateral collateral ligament", "partial thickness tear", "full thickness tear", "musculoskeletal injury", "MRI findings soft tissue", "ultrasound soft tissue", "inflammatory changes"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What soft tissue injuries were identified (e.g., tendon tears, ligament injuries, bursitis)?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple soft tissue injuries are identified, each injury should be a separate statement. If imaging reveals multiple findings, each finding is its own statement.

### Extraction Guidelines
- Record each soft tissue injury as a separate statement, including anatomical location and laterality (left/right)
- Specify the grade or severity of injury where documented (e.g., Grade II, partial thickness, full thickness, complete)
- Include the diagnostic modality that identified the injury (e.g., MRI, ultrasound, clinical examination, arthroscopy)
- Note the date of diagnosis or when the injury was identified
- Document specific structures involved (e.g., "supraspinatus tendon" rather than just "rotator cuff")
- Include associated findings such as oedema, effusion, or inflammatory changes as separate statements
- Distinguish between acute injuries and chronic/degenerative changes where documented
- Record measurements of tears or defects if provided (e.g., "2cm tear")
- Note whether injuries are described as traumatic versus degenerative in origin', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('8d26c74f-4c49-4013-aecb-7582a038ac90', 'initial_treatment', 'range_of_motion_findings', 30, 'What range of motion findings were documented during examinations?', '{"keyword": ["ROM", "degrees", "°", "/90", "within normal limits", "WNL", "full range", "limited by pain", "AMA Guides", "DRE", "flexion", "extension", "lateral flexion", "rotation", "abduction", "adduction", "internal rotation", "external rotation", "Schober", "fingertip to floor"], "semantic": ["range of motion assessment", "joint mobility examination", "flexion extension measurements", "movement restriction findings", "cervical spine range of motion", "lumbar spine mobility", "shoulder abduction adduction", "physical examination findings", "goniometer measurements", "active passive movement", "musculoskeletal examination", "spinal mobility assessment", "joint function testing", "movement limitation documented", "degrees of motion recorded", "restricted range noted", "functional capacity evaluation", "orthopaedic examination", "neck rotation assessment", "knee flexion measurement", "hip range of motion", "wrist mobility testing", "ankle dorsiflexion plantarflexion", "clinical examination movements", "impairment assessment"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What range of motion findings were documented during examinations?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if ROM was measured for multiple joints, each joint''s findings should be a separate statement. If measurements were taken on different examination dates, each should be documented separately.

### Extraction Guidelines
- Record each body region''s ROM findings as a separate statement (e.g., cervical spine, lumbar spine, shoulder, knee)
- Include the specific degree measurements when documented (e.g., "flexion 45/60 degrees")
- Note whether measurements were active ROM, passive ROM, or both
- Document the examiner''s name and examination date for each finding
- Include comparisons to normal values when stated
- Record whether ROM was limited by pain, stiffness, or other factors
- Note any inconsistencies or submaximal effort observations
- Document bilateral comparisons when provided (left vs. right)
- Include any reference to AMA Guides methodology or DRE categories
- Record qualitative descriptions (e.g., "moderately restricted," "severely limited")', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('86e8aad1-b0c4-4bdc-935d-dce28bbe4da2', 'initial_treatment', 'neurological_findings', 31, 'What neurological findings related to musculoskeletal injuries were documented?', '{"keyword": ["MRC grade", "power 4/5", "power 3/5", "reflexes absent", "reflexes diminished", "SLR positive", "straight leg raise", "Tinel''s sign", "Phalen''s test", "L4-L5", "L5-S1", "C5-C6", "C6-C7", "NCS", "EMG", "nerve conduction", "hypoaesthesia", "hyperaesthesia", "allodynia", "foot drop", "wrist drop", "grip strength", "myotomal", "dermatomal"], "semantic": ["neurological examination findings", "nerve damage assessment", "sensory deficit examination", "motor function testing", "reflex testing results", "radiculopathy symptoms", "peripheral nerve injury", "numbness and tingling", "muscle weakness findings", "dermatomal distribution", "nerve conduction studies", "EMG electromyography results", "spinal cord injury assessment", "neuropathy clinical findings", "nerve root compression", "neurological deficit musculoskeletal", "paresthesia documentation", "muscle atrophy neurogenic", "deep tendon reflexes", "upper motor neuron signs", "lower motor neuron signs", "cervical radiculopathy", "lumbar radiculopathy", "brachial plexus injury", "sciatic nerve involvement", "carpal tunnel syndrome findings", "nerve entrapment symptoms", "sensory loss pattern", "motor power grading", "neurological sequelae trauma"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What neurological findings related to musculoskeletal injuries were documented?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple nerve roots are affected, each should be documented separately. If there are multiple examination dates with different findings, each is its own statement.

### Extraction Guidelines
- Document each neurological finding separately, including the specific nerve, dermatome, or myotome affected
- Record motor power grades using the exact notation documented (e.g., "4/5", "MRC grade 3")
- Note the laterality (left, right, bilateral) for all findings
- Include the date of examination when available
- Document reflex findings with specific grades (absent, diminished, normal, brisk)
- Record sensory findings with the specific modality tested (light touch, pinprick, vibration, proprioception)
- Note any positive provocative tests (Tinel''s, Phalen''s, straight leg raise) with the specific response
- Include nerve conduction study and EMG results with specific values when documented
- Document the anatomical distribution of any neurological deficit (dermatomal, myotomal, peripheral nerve)
- Record any progression or change in neurological status over time as separate statements', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('d8446488-5566-4064-8147-c170e604ee67', 'initial_treatment', 'functional_status_changes', 32, 'What changes in functional status were documented throughout treatment?', '{"keyword": ["ADLs", "FIM score", "Barthel Index", "WHODAS", "Karnofsky", "ECOG", "ROM", "MMT", "independent", "dependent", "requires assistance", "unable to", "able to", "with difficulty", "functional capacity evaluation", "FCE", "WPI", "DRS class"], "semantic": ["functional status assessment", "activities of daily living", "ADL performance", "functional capacity evaluation", "mobility status", "physical function improvement", "functional decline", "independence level", "self-care ability", "ambulation status", "transfer ability", "functional limitations", "disability progression", "rehabilitation progress", "functional outcome measures", "work capacity", "physical restrictions", "functional impairment", "baseline function", "functional recovery", "treatment response", "clinical progress notes", "occupational therapy assessment", "physiotherapy progress", "return to work capacity", "modified duties", "whole person impairment", "functional goals", "patient progress", "daily functioning"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What changes in functional status were documented throughout treatment?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if functional status was assessed at multiple time points, each assessment is a separate statement. If different functional domains were evaluated, each domain finding is its own statement.

### Extraction Guidelines
- Document baseline functional status with the date of assessment
- Record each subsequent functional assessment chronologically with specific dates
- Note the source of each assessment (e.g., treating physician, physiotherapist, FCE provider)
- Include specific functional measures and scores where documented (e.g., FIM scores, ROM measurements, MMT grades)
- Capture changes in ADL performance (bathing, dressing, toileting, transfers, feeding, continence)
- Document mobility changes including ambulation distance, assistive device use, and gait quality
- Record work capacity assessments including restrictions, limitations, and fitness for duty determinations
- Note any formal impairment ratings (WPI percentages, DRS classifications)
- Distinguish between patient-reported function and objectively measured function
- Capture both improvements and deterioration in functional status', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('fde20e58-f24c-4400-a27a-99a1c42b5cd4', 'initial_treatment', 'complications', 33, 'Were there any complications during treatment or recovery?', '{"keyword": ["complication", "complicated by", "adverse event", "adverse reaction", "DVT", "PE", "SSI", "HAI", "MRSA", "dehiscence", "haematoma", "seroma", "return to OT", "unplanned admission", "ICU admission", "code blue", "MET call", "deteriorating patient", "incident report", "RiskMan", "IIMS", "open disclosure", "sentinel event"], "semantic": ["complications during treatment", "adverse events", "post-operative complications", "recovery problems", "treatment side effects", "unexpected outcomes", "surgical complications", "wound infection", "delayed healing", "post-procedural complications", "medication adverse reactions", "treatment failure", "hospital acquired infection", "deterioration in condition", "setback during recovery", "rehabilitation difficulties", "secondary conditions", "iatrogenic injury", "failed procedure", "unplanned return to theatre", "readmission to hospital", "prolonged recovery", "poor wound healing", "nerve damage", "blood loss requiring transfusion", "allergic reaction to medication", "post-surgical pain", "functional decline", "therapy complications", "medical error"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
Were there any complications during treatment or recovery?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if there were multiple complications, each complication is a separate statement. If a complication required specific intervention, that is its own statement.

### Extraction Guidelines
- Document each complication separately with its date of onset, nature, and severity
- Record the treatment or procedure during which the complication occurred
- Note any escalation of care (e.g., MET calls, ICU transfers, return to theatre)
- Include infections with the organism identified if documented
- Record any blood transfusions, their indication, and volume
- Document wound complications including dehiscence, haematoma, seroma, or infection
- Note any medication reactions with the specific drug and reaction type
- Record unplanned readmissions with the reason and timeframe
- Include any documented incidents, near-misses, or sentinel events
- Note prolonged length of stay attributed to complications
- Document any permanent sequelae resulting from complications', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('fe96e14f-4fce-4329-b675-20eab9945d6e', 'initial_treatment', 'work_capacity_recommendations', 34, 'What recommendations were made regarding work capacity or return to work?', '{"keyword": ["fit for pre-injury duties", "unfit for usual occupation", "certificate of capacity", "WorkCover", "suitable employment", "no current work capacity", "current work capacity", "SIRA", "fit for selected duties", "hours per week", "RTW", "upgraded duties", "work trial"], "semantic": ["work capacity assessment", "return to work recommendations", "fitness for duty", "occupational restrictions", "work limitations", "suitable duties", "modified duties", "light duties", "graduated return to work", "vocational capacity", "employment restrictions", "functional capacity evaluation", "ability to work", "work readiness", "occupational rehabilitation", "workplace modifications", "hours per week capacity", "physical work restrictions", "sedentary work only", "pre-injury duties", "alternative employment", "retraining recommendations", "permanent impairment work impact", "lifting restrictions", "sitting standing tolerance", "unfit for work", "fit for selected duties", "capacity for remunerative work"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What recommendations were made regarding work capacity or return to work?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple practitioners have provided work capacity opinions, each opinion is a separate statement. If capacity has changed over time, each assessment point is its own statement.

### Extraction Guidelines
- Identify the source of each recommendation (treating doctor, IME, rehabilitation provider, insurer)
- Note the date of each work capacity assessment or recommendation
- Capture specific hour restrictions (e.g., "fit for 15 hours per week")
- Record physical restrictions precisely (e.g., "no lifting over 5kg", "avoid prolonged sitting beyond 30 minutes")
- Document whether the claimant is certified as having "no current work capacity" or "current work capacity"
- Note fitness for pre-injury duties versus selected/modified duties versus total unfitness
- Capture any graduated return to work plans with timeframes
- Record recommendations for workplace modifications or equipment
- Include any opinions on long-term vocational capacity or need for retraining
- Note discrepancies between different assessors'' opinions on work capacity', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('1ec5a89b-1da7-41b9-8fe1-a833a8338389', 'initial_treatment', 'documentation_gaps', 35, 'Are there any gaps in documentation or unclear information noted?', '{"keyword": ["N/A", "not available", "not provided", "unable to obtain", "records outstanding", "no documentation", "unclear", "illegible", "missing", "incomplete", "not stated", "unknown", "unspecified", "nil received", "awaiting records", "to be confirmed", "TBC", "query", "?", "[blank]", "not recorded"], "semantic": ["documentation gaps", "incomplete medical records", "missing information", "unclear documentation", "records not available", "insufficient detail", "inadequate documentation", "information not provided", "records unavailable for review", "incomplete history", "missing clinical notes", "documentation deficiencies", "unable to determine from records", "inconsistent information", "conflicting accounts", "discrepancies in records", "limited documentation", "records not obtained", "outstanding records", "further information required", "clarification needed", "ambiguous findings", "poorly documented", "illegible notes", "unsigned documents", "undated entries", "missing signatures", "incomplete referral", "no records available", "gaps in treatment history"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
Are there any gaps in documentation or unclear information noted?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple records are noted as missing, each should be a separate statement. If there are multiple documentation deficiencies from different sources or dates, each is its own statement.

### Extraction Guidelines
- Note the specific type of documentation gap (e.g., missing records, illegible entries, unsigned documents, conflicting information)
- Identify which records or time periods are affected by the gap
- Record the source that identified or noted the documentation deficiency
- Capture any stated reasons for missing or incomplete documentation
- Document any requests for further information or outstanding record requests
- Note discrepancies or conflicts between different sources of information
- Record any instances where clinical findings or opinions could not be determined due to documentation limitations
- Identify the clinical or legal significance of the gap where stated', NULL, true, '2026-02-04 23:43:34.71029+00', '2026-02-04 23:43:34.71029+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('4725d405-c278-4f59-959d-2e11ff95540c', 'past_treatment', 'chronic_medical_conditions', 1, 'What chronic medical conditions does the patient have?', '{"keyword": ["PMHx", "PMH:", "PAST MEDICAL HISTORY", "Problem List", "Active Diagnoses", "Chronic Conditions", "Comorbidities:", "Background:", "Known history of", "Long-term conditions", "ICD-10", "diabetes mellitus", "hypertension", "COPD", "asthma", "chronic kidney disease", "CKD", "Type 2 DM", "T2DM", "CCF", "AF", "osteoarthritis"], "semantic": ["chronic medical conditions", "ongoing health problems", "long-term illness", "pre-existing conditions", "comorbidities", "past medical history", "medical history summary", "chronic disease management", "persistent health issues", "underlying medical conditions", "established diagnoses", "current medical problems", "active problem list", "significant medical history", "longstanding conditions", "chronic illness requiring treatment", "managed conditions", "patient carries diagnosis of", "background medical history", "health conditions requiring ongoing care"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What chronic medical conditions does the patient have?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if a patient has multiple chronic conditions, each condition should be documented as a separate statement. If dates of diagnosis, severity, or staging information are available, include these details within the relevant statement.

### Extraction Guidelines
- Record each chronic condition as a separate statement, including the specific diagnosis name as documented
- Include the date of diagnosis or when the condition was first noted, if available
- Note the current status of each condition (e.g., well-controlled, poorly controlled, stable, progressive)
- Document any staging, grading, or severity classifications (e.g., CKD Stage 3, NYHA Class II heart failure)
- Include relevant subtypes or specifications (e.g., Type 2 diabetes mellitus, persistent atrial fibrillation)
- Record any conditions described as "history of" that remain relevant to ongoing care
- Distinguish between active chronic conditions and resolved conditions where documentation permits
- Note any conditions explicitly listed on problem lists or active diagnosis lists
- Include conditions mentioned in the context of ongoing medication management', NULL, true, '2026-02-04 23:43:34.71853+00', '2026-02-04 23:43:34.71853+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('d25eb94e-88af-4e88-ace8-4d772e589954', 'past_treatment', 'ongoing_health_issues', 2, 'What ongoing health issues does the patient have?', '{"keyword": ["PMHx", "past medical history", "problem list", "active problems", "chronic", "ongoing", "long-standing", "permanent", "continues to suffer", "still experiencing", "remains symptomatic", "ICD-10", "Dx", "current Rx"], "semantic": ["chronic conditions", "ongoing medical problems", "current diagnoses", "persistent symptoms", "long-term health conditions", "comorbidities", "pre-existing conditions", "active medical issues", "continuing treatment", "medical history", "chronic disease management", "recurring symptoms", "permanent impairment", "residual symptoms", "current medications", "ongoing care requirements", "chronic pain", "functional limitations", "disability status", "prognosis", "future treatment needs", "maintenance therapy"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What ongoing health issues does the patient have?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if the patient has multiple chronic conditions, each diagnosis is a separate statement. If there are multiple medications for ongoing management, each is its own statement.

### Extraction Guidelines
- **Distinguish ongoing from resolved**: Only extract conditions that are currently active or require ongoing management; do not include conditions explicitly noted as resolved or historical
- **Include diagnosis dates**: When available, note when each chronic condition was first diagnosed or identified
- **Capture severity and control status**: Document whether conditions are described as well-controlled, poorly controlled, stable, or worsening
- **Note current treatments**: Include ongoing medications, therapies, or interventions being used to manage each condition
- **Document functional impact**: Extract any statements about how ongoing conditions affect the patient''s daily activities or work capacity
- **Identify treating providers**: Note which specialists or providers are managing specific chronic conditions
- **Record relevant measurements**: Include current clinical values (e.g., HbA1c for diabetes, blood pressure readings for hypertension)
- **Separate pre-existing from incident-related**: Clearly distinguish conditions that existed before any subject incident from those that developed afterward', NULL, true, '2026-02-04 23:43:34.71853+00', '2026-02-04 23:43:34.71853+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('dcf8aadb-1718-4b61-bf50-b888309c3533', 'past_treatment', 'prior_injury_dates', 3, 'What are the exact dates of previous injuries or accidents?', '{"keyword": ["DOI", "date of accident", "DOA", "sustained on", "injured on", "occurred on", "MVA", "RTA", "WorkCover", "CTP claim", "TAC claim", "prior claim", "index injury", "original injury", "approximately", "on or about"], "semantic": ["previous injury history", "prior accident details", "date of injury", "incident occurred on", "past medical trauma", "previous workers compensation claim", "earlier motor vehicle accident", "pre-existing injury", "historical injuries", "accident timeline", "injury chronology", "prior trauma history", "previous workplace incident", "date of onset", "mechanism of injury", "circumstances of accident", "slip and fall incident", "sporting injury history", "childhood injuries", "prior hospitalisations", "emergency department presentations", "previous surgical history", "antecedent events", "precipitating incident"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What are the exact dates of previous injuries or accidents?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if the claimant sustained a back injury in 2015 and a separate knee injury in 2018, each should be recorded as a separate statement with its specific date.

### Extraction Guidelines
- Record each injury or accident as a separate statement with its specific date
- Include the exact date format as documented (e.g., "15 March 2019" or "March 2019" or "2019")
- Where only approximate dates are provided, include qualifying language (e.g., "approximately," "on or about," "in or around")
- Specify the body part(s) affected and mechanism of injury where documented
- Note the context of each injury (workplace, motor vehicle accident, sporting, domestic, etc.)
- Include any associated claim numbers or compensation scheme references (WorkCover, CTP, TAC)
- Distinguish between the index injury (subject of current claim) and prior injuries
- Record childhood injuries separately, noting age or year if date is imprecise
- Include dates of any related hospitalisations or emergency presentations', NULL, true, '2026-02-04 23:43:34.71853+00', '2026-02-04 23:43:34.71853+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('e9e53b18-3597-416d-95b0-6fb3f9de5f9f', 'past_treatment', 'prior_injury_mechanism', 4, 'What was the mechanism of injury for each prior injury?', '{"keyword": ["MOI", "mechanism:", "caused by", "sustained when", "injured while", "occurred when", "resulted from", "due to", "following a", "as a result of", "prior injury", "previous injury", "past injury", "history of injury", "PMHx", "MVA", "RTA", "LOI", "FOOSH"], "semantic": ["mechanism of injury", "how the injury occurred", "cause of injury", "injury causation", "manner of injury", "mode of injury", "circumstances of accident", "injury event description", "traumatic incident", "prior injuries history", "previous injury details", "antecedent trauma", "pre-existing injury", "past medical history injuries", "accident description", "incident report", "nature and cause of injury", "biomechanics of injury", "force applied", "impact mechanism", "twisting injury", "lifting injury", "fall description", "struck by object", "motor vehicle accident mechanism", "workplace injury circumstances", "sporting injury cause", "repetitive strain mechanism", "overexertion injury", "slip trip fall", "blunt force trauma", "hyperextension hyperflexion", "crush injury mechanism"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What was the mechanism of injury for each prior injury?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. Each prior injury should have its own statement describing its mechanism. If multiple details exist about a single injury''s mechanism, separate them into individual statements.

### Extraction Guidelines
- Document each prior injury separately with its specific mechanism
- Include the body part injured, the date (if available), and the precise mechanism
- Describe the activity being performed at the time of injury (e.g., lifting, bending, falling)
- Note the direction and type of force involved (e.g., twisting, hyperextension, direct impact)
- Record the environment or setting where the injury occurred (workplace, home, sporting activity)
- Distinguish between acute traumatic mechanisms and repetitive/cumulative mechanisms
- Include any objects or equipment involved in the injury event
- Note whether the mechanism was witnessed or self-reported
- Preserve exact terminology used by treating practitioners or in incident reports', NULL, true, '2026-02-04 23:43:34.71853+00', '2026-02-04 23:43:34.71853+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('04204180-9093-417e-96b6-a47e492e255d', 'past_treatment', 'prior_injury_claim_type', 5, 'What type of claim was associated with each prior injury (e.g., Workers'' Compensation)?', '{"keyword": ["WorkCover", "Workers Compensation", "CTP", "Compulsory Third Party", "TAC", "icare", "Comcare", "Return to Work SA", "NIISQ", "public liability", "TPD", "total and permanent disability", "income protection", "s66", "s67", "WPI", "lump sum", "weekly benefits", "common law", "no-fault", "MVA claim"], "semantic": ["prior injury claim type", "workers compensation claim", "previous compensation history", "nature of claim", "claim lodged for injury", "type of benefits received", "insurance claim category", "motor vehicle accident claim", "public liability claim", "personal injury claim", "third party claim", "common law damages", "statutory benefits", "previous workplace injury", "compensable injury history", "claim jurisdiction", "insurer liability", "injury compensation scheme", "prior claims experience", "benefit entitlements received"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What type of claim was associated with each prior injury (e.g., Workers'' Compensation)?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if the claimant had a workers'' compensation claim for one injury and a CTP claim for another, each should be a separate statement. If multiple benefits were received under different schemes, each is its own statement.

### Extraction Guidelines
- Link each claim type explicitly to the specific injury it relates to (e.g., "The claimant''s 2018 back injury was the subject of a Workers Compensation claim through icare")
- Identify the specific compensation scheme or insurer where documented (e.g., WorkCover NSW, TAC Victoria, Comcare)
- Note whether claims were statutory (no-fault) or common law in nature
- Record any specific benefit types received (weekly payments, lump sum, s66/s67 impairment benefits, TPD)
- Distinguish between accepted and disputed claims where this information is available
- Include claim reference numbers or insurer names if documented
- Note the jurisdiction of each claim where specified', NULL, true, '2026-02-04 23:43:34.71853+00', '2026-02-04 23:43:34.71853+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('0fe5d8da-7515-4243-8027-6896ae5e9214', 'past_treatment', 'prior_injury_treatment', 6, 'What treatment was received for each prior injury?', '{"keyword": ["Rx", "Tx", "treated with", "management plan", "referred to", "physiotherapy", "hydrotherapy", "cortisone injection", "steroid injection", "analgesia", "NSAIDs", "Panadol", "Nurofen", "Endone", "Targin", "Lyrica", "previous treatment", "prior treatment", "past treatment", "earlier treatment", "conservative management", "surgical intervention", "arthroscopy", "MRI", "CT scan", "X-ray"], "semantic": ["treatment for previous injury", "prior injury management", "past injury therapy", "historical injury care", "previous accident treatment", "earlier injury rehabilitation", "treatment history", "medical management of injury", "therapeutic intervention", "conservative treatment", "surgical treatment", "physiotherapy for injury", "medication prescribed", "pain management", "rehabilitation program", "recovery treatment", "pre-existing condition treatment", "previous medical care", "injury treated with", "attended for treatment", "course of treatment", "clinical management", "presenting complaint treatment", "injury episode care", "workers compensation treatment"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What treatment was received for each prior injury?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if a prior back injury was treated with both physiotherapy and cortisone injections, each treatment modality should be a separate statement. If multiple prior injuries each received different treatments, document each injury-treatment combination separately.

### Extraction Guidelines
- Link each treatment explicitly to the specific prior injury it addressed (e.g., "For the 2018 lumbar spine injury, the claimant received...")
- Document the type of treatment (conservative, surgical, pharmacological, allied health)
- Include specific medication names, dosages, and frequencies where documented
- Note the treating practitioner or facility when available
- Record the duration or number of sessions for ongoing treatments (e.g., "six sessions of physiotherapy")
- Capture referrals made for treatment even if outcome is not documented
- Distinguish between treatments for different episodes of the same body part
- Include diagnostic imaging only when it formed part of the treatment pathway', NULL, true, '2026-02-04 23:43:34.71853+00', '2026-02-04 23:43:34.71853+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('ef6bf95d-0593-4eaa-81b6-715ca300a49a', 'past_treatment', 'prior_injury_treatment_outcome', 7, 'What was the outcome of treatment for each prior injury?', '{"keyword": ["resolved", "fully recovered", "good recovery", "poor outcome", "failed treatment", "symptoms settled", "returned to full duties", "fit for work", "unfit for work", "permanent impairment", "RTW", "MMI", "discharged from care", "treatment completed", "ongoing treatment", "pre-injury status", "baseline function", "asymptomatic", "remained symptomatic"], "semantic": ["treatment outcome prior injury", "recovery from previous injury", "response to treatment", "clinical improvement", "resolution of symptoms", "healing progress", "rehabilitation outcome", "functional recovery", "return to work after injury", "pre-existing condition treatment", "previous injury management", "past medical treatment results", "symptom resolution", "treatment efficacy", "prognosis following treatment", "discharge status", "condition at end of treatment", "therapy effectiveness", "post-treatment function", "injury recovery timeline", "ceased treatment", "maximum medical improvement", "residual symptoms after treatment", "complete recovery", "partial recovery", "ongoing symptoms despite treatment"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What was the outcome of treatment for each prior injury?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if the claimant had three prior injuries with different outcomes, each outcome is a separate statement. If a single prior injury had multiple treatment phases with different outcomes, each is its own statement.

### Extraction Guidelines
- Link each treatment outcome explicitly to the specific prior injury it relates to (e.g., "Following treatment for his 2015 right shoulder injury, Mr Smith made a full recovery and returned to pre-injury duties")
- Document the nature of recovery: complete recovery, partial recovery, or no improvement
- Record return to work status where documented (full duties, modified duties, unable to return)
- Note any residual symptoms, permanent impairment, or ongoing limitations following treatment
- Include timeframes for recovery where specified
- Document maximum medical improvement (MMI) determinations if present
- Record discharge status from treating practitioners
- Note if treatment was ongoing at the time of the index injury
- Distinguish between the claimant''s self-reported recovery and clinician-documented outcomes', NULL, true, '2026-02-04 23:43:34.71853+00', '2026-02-04 23:43:34.71853+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('9a8d9f50-3c6e-42f2-b60a-48e58de10d4e', 'past_treatment', 'prior_surgical_procedures', 8, 'What prior surgical procedures has the patient undergone?', '{"keyword": ["past surgical history", "PSH:", "PSHx", "surgical hx", "previous surgery", "operation report", "operative report", "procedure performed", "appendicectomy", "cholecystectomy", "hysterectomy", "caesarean section", "C-section", "LSCS", "arthroscopy", "laparoscopy", "hernia repair", "ORIF", "spinal fusion", "laminectomy", "discectomy", "tonsillectomy", "colonoscopy", "gastroscopy", "-ectomy", "-otomy", "-plasty"], "semantic": ["surgical history", "previous operations", "prior procedures", "past surgeries", "operative history", "surgical intervention", "underwent surgery", "previous surgical treatment", "history of operations", "surgical background", "postoperative", "pre-existing surgical", "previous anaesthetic", "theatre history", "intraoperative", "excision performed", "resection history", "reconstruction surgery", "repair procedure", "surgical management", "day surgery", "elective surgery", "emergency operation", "laparoscopic procedure", "arthroscopic surgery", "open surgery"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What prior surgical procedures has the patient undergone?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if the patient has undergone multiple surgeries, each procedure should be documented as a separate statement. If there are multiple dates, surgeons, hospitals, or indications for surgery, each relevant detail should be captured.

### Extraction Guidelines
- Record each surgical procedure as a separate statement, including the procedure name, date (if documented), and facility or surgeon (if available)
- Distinguish between diagnostic procedures (e.g., diagnostic laparoscopy) and therapeutic procedures (e.g., laparoscopic cholecystectomy)
- Note the surgical approach where documented (open, laparoscopic, arthroscopic, endoscopic, robotic-assisted)
- Include the indication or reason for surgery if stated
- Document any reported complications from prior surgeries (e.g., wound infection, adhesions, nerve injury)
- Record anaesthetic type if specified (general, spinal, epidural, local)
- Capture childhood surgeries and procedures performed at other institutions if mentioned
- Note if the patient explicitly denies any prior surgical history
- Include endoscopic procedures (gastroscopy, colonoscopy, bronchoscopy) as these involve instrumentation
- Record any surgical implants or hardware mentioned (joint replacements, pacemakers, mesh, fixation devices)', NULL, true, '2026-02-04 23:43:34.71853+00', '2026-02-04 23:43:34.71853+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('a9bf46bd-6151-464f-a0c0-9fafc1c49fc2', 'past_treatment', 'previous_imaging_results', 9, 'What were the results of previous imaging studies?', '{"keyword": ["IMPRESSION:", "FINDINGS:", "COMPARISON:", "XR ", "CT ", "MRI ", "USS", "U/S", "plain film", "no acute", "unremarkable", "within normal limits", "degenerative changes", "disc bulge", "disc protrusion", "signal change", "fracture", "lesion", "opacity", "effusion"], "semantic": ["imaging studies results", "radiology findings", "diagnostic imaging report", "scan results", "X-ray findings", "MRI results", "CT scan findings", "ultrasound report", "radiological examination", "imaging interpretation", "radiologist opinion", "prior imaging", "previous scans", "imaging history", "diagnostic images reviewed", "comparison with previous studies", "interval change imaging", "bone scan results", "nuclear medicine findings", "PET scan report", "mammography results", "fluoroscopy findings", "angiography results", "imaging abnormalities", "radiographic changes", "imaging impression", "film review"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What were the results of previous imaging studies?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple imaging studies were performed, each study''s findings should be a separate statement. If a single study has multiple distinct findings, each finding warrants its own statement.

### Extraction Guidelines
- Record the imaging modality (X-ray, CT, MRI, ultrasound, etc.), body part examined, and date of study when available
- Capture the radiologist''s impression or conclusion as the primary finding
- Document specific abnormalities including location, size, and characteristics
- Note any comparisons with prior imaging and whether findings are stable, improved, or worsened
- Include both positive findings (abnormalities detected) and pertinent negative findings (normal results)
- Record the name of the reporting radiologist or facility when documented
- Distinguish between definitive findings and those described as possible, probable, or suspected
- Capture any recommendations for follow-up imaging or further evaluation', NULL, true, '2026-02-04 23:43:34.71853+00', '2026-02-04 23:43:34.71853+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('38e10a59-8747-452f-a7bc-3fe440d4a7b3', 'past_treatment', 'prior_medications_prescribed', 10, 'What medications were prescribed for prior conditions?', '{"keyword": ["PBS", "Pharmaceutical Benefits Scheme", "regular medications", "current Rx", "medication list", "drug history", "Hx:", "PMHx", "past medical history", "on admission was taking", "usual medications", "prescribed for", "dispensed", "repeats", "Webster pack", "dosette", "PRN", "bd", "tds", "nocte", "mane"], "semantic": ["medications prescribed for pre-existing conditions", "prior medical history drug treatment", "pharmaceutical management of previous illness", "medication history before injury", "treatment regimen for existing conditions", "drugs taken for chronic conditions", "prescription history prior to accident", "pre-injury medication list", "pharmacotherapy for comorbidities", "maintenance medications", "regular medications on admission", "current medications at presentation", "medication reconciliation", "drug therapy for underlying conditions", "antecedent medical treatment", "previous prescriptions", "long-term medication use", "baseline medications", "home medications"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What medications were prescribed for prior conditions?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. Each medication should be recorded as a separate statement, including the drug name, dosage, frequency, and the condition it was prescribed for where documented.

### Extraction Guidelines
- Record each medication as a separate fact statement, including drug name, strength, dose, and frequency where available
- Link each medication to the specific prior condition it was prescribed to treat when documented
- Note the prescribing doctor and date of prescription if recorded
- Include both generic and brand names where both are documented
- Capture the route of administration (oral, topical, inhaled, etc.) when specified
- Record whether medications were PBS-subsidised or private prescriptions if noted
- Note any medication changes, cessations, or dosage adjustments for prior conditions
- Include over-the-counter medications if documented as regular treatments for prior conditions
- Distinguish between medications for prior conditions versus those commenced after the index injury', NULL, true, '2026-02-04 23:43:34.71853+00', '2026-02-04 23:43:34.71853+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('fd0709b8-ea92-422f-8213-be9d4736e17f', 'past_treatment', 'ongoing_symptoms_prior_conditions', 11, 'What ongoing symptoms does the patient have from prior conditions?', '{"keyword": ["continues to experience", "still complains of", "ongoing", "persistent", "chronic", "residual", "pre-existing", "prior to", "history of", "PMHx", "PHx", "background history", "current presentation", "at time of review", "remains symptomatic", "unchanged since", "stable impairment", "WPI", "whole person impairment", "DRE", "AMA Guides"], "semantic": ["ongoing symptoms", "persistent complaints", "residual symptoms", "continuing problems", "chronic symptoms", "current symptoms", "present complaints", "lasting effects", "permanent impairment", "long-term sequelae", "pre-existing conditions", "prior medical history", "previous injuries", "past conditions", "comorbidities", "underlying conditions", "symptom progression", "functional limitations", "daily activities affected", "quality of life impact", "pain levels current", "mobility restrictions", "cognitive difficulties", "psychological symptoms ongoing", "treatment response", "unresolved complaints", "symptom diary", "patient reported outcomes", "clinical examination findings", "subjective complaints"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What ongoing symptoms does the patient have from prior conditions?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if the patient has ongoing symptoms from multiple prior conditions, each symptom and its associated condition should be a separate statement. If symptoms affect different body systems or have different characteristics (frequency, severity, triggers), each should be documented separately.

### Extraction Guidelines
- Clearly identify the prior condition or injury that is the source of each ongoing symptom
- Document the nature, location, frequency, and severity of each symptom where available
- Note the duration of symptoms and any changes over time
- Record any functional impact or limitations caused by ongoing symptoms
- Include any treatments currently being used to manage ongoing symptoms
- Distinguish between symptoms that are stable versus those that are progressive
- Note any assessments of permanent impairment or whole person impairment ratings
- Document the temporal relationship between prior conditions and current symptoms
- Include both subjective complaints reported by the patient and objective clinical findings', NULL, true, '2026-02-04 23:43:34.71853+00', '2026-02-04 23:43:34.71853+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('b2634240-ffae-4e7b-8318-119e092ccc7a', 'past_treatment', 'relevance_to_current_claim', 12, 'Which prior injuries or conditions are relevant to the current claim or affected body parts?', '{"keyword": ["pre-existing", "prior history", "previous injury", "past medical history", "PMHx", "PHx", "background history", "degenerative", "pre-accident", "pre-incident", "previous claim", "earlier claim", "old fracture", "previous surgery", "constitutional", "longstanding", "chronic", "recurrent", "apportionment", "causation", "contributing factor", "material contribution"], "semantic": ["pre-existing condition", "prior injury history", "previous medical history", "past injuries", "antecedent conditions", "previous trauma to affected area", "degenerative changes predating injury", "prior treatment for same body part", "historical complaints", "previous symptoms same region", "earlier accidents or injuries", "pre-injury health status", "baseline condition before incident", "previous workers compensation claims", "prior motor vehicle accidents", "existing disability", "chronic condition history", "previous surgery same area", "old injury same site", "constitutional factors", "underlying pathology", "predisposing factors", "previous episodes of pain", "recurrent condition", "longstanding symptoms", "previous imaging findings", "earlier diagnosis same condition", "comorbidities affecting recovery", "aggravation of pre-existing condition", "exacerbation of prior injury"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
Which prior injuries or conditions are relevant to the current claim or affected body parts?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if the claimant had two prior injuries to the same body part, each should be a separate statement. If there are multiple prior surgeries, treatments, or conditions, each is its own statement.

### Extraction Guidelines
- Prioritise conditions affecting the same body parts as the current claim
- Note the date or timeframe of each prior injury or condition when documented
- Record prior imaging findings (X-rays, MRIs, CT scans) showing pre-existing pathology
- Include previous workers'' compensation claims or motor vehicle accidents
- Document any prior surgeries to currently affected body parts
- Note degenerative changes described as predating the index incident
- Record any medical opinions regarding pre-existing versus incident-related pathology
- Include chronic conditions that may affect the same anatomical regions
- Note any documented symptom-free intervals between prior conditions and current claim
- Record statements from the claimant about prior injuries or conditions', NULL, true, '2026-02-04 23:43:34.71853+00', '2026-02-04 23:43:34.71853+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('8a2905fc-a221-48fd-b9ef-803252eb3a37', 'past_treatment', 'documentation_gaps', 13, 'What gaps or unclear information exist in the medical documentation?', '{"keyword": ["not documented", "no record of", "unable to obtain", "records unavailable", "not stated", "unclear", "unknown", "N/A", "nil recorded", "not specified", "awaiting results", "pending", "no evidence of", "not provided", "unable to verify", "discrepancy", "inconsistent with", "contrary to", "does not correlate", "further information required"], "semantic": ["incomplete medical records", "missing documentation", "gaps in treatment history", "unclear diagnosis", "insufficient clinical information", "inadequate medical history", "undocumented symptoms", "missing test results", "incomplete clinical notes", "lack of follow-up records", "absent imaging reports", "missing specialist referrals", "inconsistent medical records", "contradictory clinical findings", "unexplained treatment gaps", "missing consent forms", "incomplete discharge summary", "absent progress notes", "undocumented medications", "missing pathology results", "unclear causation", "insufficient evidence", "records not available", "documentation deficiencies", "unverified history", "conflicting accounts", "ambiguous findings", "poorly documented", "records outstanding"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What gaps or unclear information exist in the medical documentation?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple records are missing, each missing record type is a separate statement. If there are multiple inconsistencies or gaps identified, each is its own statement.

### Extraction Guidelines
- Identify explicit statements where clinicians note missing information (e.g., "history unable to be obtained," "records not available")
- Document any time periods where treatment records are absent or incomplete
- Note instances where test results, imaging, or pathology reports are referenced but not present in the documentation
- Capture contradictions between different clinical notes or between patient-reported history and documented findings
- Record instances where causation or mechanism of injury is stated as unclear or unknown
- Identify missing referral letters, specialist reports, or follow-up documentation
- Note incomplete sections in standardised forms, discharge summaries, or operative reports
- Document any instances where consent, allergies, or medication lists are incomplete or absent
- Capture statements indicating information is pending, awaited, or outstanding', NULL, true, '2026-02-04 23:43:34.71853+00', '2026-02-04 23:43:34.71853+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('a6298286-1506-4ddf-9408-ede1d495a773', 'radiology_reports', 'examination_date', 1, 'What is the date of the radiology examination?', '{"keyword": ["Date of Examination", "Examination Date", "Study Date", "Date of Study", "Scan Date", "Date Performed", "Date of Service", "Acquired:", "Performed:", "XR ", "CT ", "MRI ", "U/S", "RADIOLOGY REPORT", "IMAGING REPORT", "I-MED", "Qscan", "Medicare MBS"], "semantic": ["radiology examination date", "imaging study performed", "diagnostic imaging report", "X-ray examination", "CT scan date", "MRI scan performed", "ultrasound examination", "radiological investigation", "date of imaging", "radiographer report", "medical imaging findings", "scan appointment", "nuclear medicine study", "fluoroscopy examination", "mammography date", "PET scan performed", "interventional radiology procedure", "imaging service date", "radiologist interpretation"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What is the date of the radiology examination?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. If multiple imaging studies were performed on different dates, each examination date should be recorded as a separate statement. If the same body part was imaged on multiple occasions, each instance requires its own statement.

### Extraction Guidelines
- Record each radiology examination date as a separate fact, specifying the type of imaging (e.g., X-ray, CT, MRI, ultrasound)
- Include the body part or region examined when documented (e.g., "CT scan of the lumbar spine")
- Note the imaging facility or provider if specified (e.g., I-MED Radiology, Qscan)
- Distinguish between the date the study was performed and the date the report was issued
- If multiple views or sequences were obtained during a single examination, treat this as one examination date
- Record both the examination date and accession number if available for precise identification
- Note any contrast administration (e.g., "with contrast," "non-contrast") as part of the study description', NULL, true, '2026-02-04 23:43:34.722779+00', '2026-02-04 23:43:34.722779+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('60bfc2a8-c694-44ca-b660-25f8c74e4d1f', 'radiology_reports', 'examination_type', 2, 'What type of radiology examination was performed (e.g., MRI, CT, X-Ray, Ultrasound, Bone Scan, Nerve Conduction Study)?', '{"keyword": ["MRI", "CT scan", "X-Ray", "X-ray", "Ultrasound", "Bone Scan", "NCS", "EMG", "SPECT", "PET", "fluoroscopy", "myelogram", "discogram", "arthrogram", "DEXA", "DXA", "T1 weighted", "T2 weighted", "STIR", "I-MED", "Qscan", "Queensland X-Ray", "Radiology Report", "IMAGING", "Nerve Conduction Study"], "semantic": ["radiology examination performed", "diagnostic imaging study", "medical imaging investigation", "radiological findings", "imaging modality used", "MRI scan of spine", "CT scan results", "X-ray examination", "ultrasound investigation", "bone scan nuclear medicine", "nerve conduction study EMG", "magnetic resonance imaging findings", "computed tomography report", "plain film radiograph", "diagnostic ultrasound sonography", "nuclear medicine bone scintigraphy", "electrodiagnostic testing", "imaging report impression", "radiologist opinion", "scan demonstrated findings", "imaging revealed abnormality", "contrast enhanced study", "weight bearing views", "flexion extension views"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What type of radiology examination was performed (e.g., MRI, CT, X-Ray, Ultrasound, Bone Scan, Nerve Conduction Study)?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct imaging study should be its own object in the facts array. For example, if the claimant underwent an MRI of the lumbar spine and a separate CT scan of the cervical spine, each is a separate statement. Multiple imaging studies of the same body part on different dates are also separate statements.

### Extraction Guidelines
- Identify the specific imaging modality (MRI, CT, X-ray, ultrasound, bone scan, NCS/EMG, etc.)
- Record the body part or region examined (e.g., lumbar spine, right knee, cervical spine)
- Include the date of the examination when documented
- Note the imaging facility or radiology provider if specified (e.g., I-MED Radiology, Qscan)
- Distinguish between pre-incident and post-incident imaging where relevant
- For MRI studies, note if specific sequences are mentioned (T1, T2, STIR, contrast-enhanced)
- For X-rays, note special views if documented (weight-bearing, flexion-extension, AP, lateral)
- Include the reporting radiologist''s name if provided
- Nerve conduction studies and EMG should be recorded as electrodiagnostic tests with the referring specialist noted', NULL, true, '2026-02-04 23:43:34.722779+00', '2026-02-04 23:43:34.722779+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('a4ffc932-420f-4f63-8daf-aa19e9cb4580', 'radiology_reports', 'body_side', 3, 'Which side of the body was examined (Left/Right), if applicable?', '{"keyword": ["L)", "R)", "(L)", "(R)", "left", "right", "LHS", "RHS", "Lt", "Rt", "L/S", "R/S", "bilateral", "unilateral", "left-sided", "right-sided", "sinister", "dexter", "LUL", "RUL", "LLL", "RLL"], "semantic": ["left side examination", "right side examination", "laterality of injury", "affected limb", "unilateral findings", "ipsilateral", "contralateral", "side of body injured", "dominant hand", "non-dominant side", "extremity examined", "limb assessment", "body side affected", "left upper limb", "right lower limb", "injured extremity", "physical examination findings", "musculoskeletal examination", "neurological examination side", "orthopaedic assessment laterality"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
Which side of the body was examined (Left/Right), if applicable?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple body parts were examined on different sides, each should be a separate statement. If bilateral examination occurred, document this explicitly.

### Extraction Guidelines
- Specify the exact body part or anatomical structure along with its laterality (e.g., "right knee," "left shoulder," "right upper limb")
- Note whether findings are described as unilateral (one side) or bilateral (both sides)
- Record if the affected side is identified as the dominant or non-dominant side
- Capture any comparison between sides (e.g., "right side compared to left")
- Document laterality for each distinct body region examined (upper limb, lower limb, trunk)
- Be alert to abbreviations such as (L), (R), Lt, Rt, LUL (left upper limb), RLL (right lower limb)
- If multiple examinations occurred on different dates, note the laterality for each examination separately', NULL, true, '2026-02-04 23:43:34.722779+00', '2026-02-04 23:43:34.722779+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('f5c41bae-a755-4533-bf82-e9c24047e0ba', 'radiology_reports', 'body_part', 4, 'What body part or anatomical region was examined?', '{"keyword": ["on examination", "O/E", "examination revealed", "inspection of", "palpation of", "examined the", "cervical spine", "lumbar spine", "thoracic spine", "left shoulder", "right shoulder", "left knee", "right knee", "ROM", "L5/S1", "C5/C6", "rotator cuff", "ACL", "examination of his", "examination of her"], "semantic": ["body part examined", "anatomical region assessment", "physical examination findings", "area of injury inspected", "clinical examination site", "region of complaint", "affected body area", "site of pathology", "musculoskeletal examination", "neurological examination region", "orthopaedic assessment area", "body system examined", "location of symptoms", "injured structure assessment", "examination of the spine", "upper limb examination", "lower limb examination", "joint examination", "soft tissue examination", "range of motion testing site"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What body part or anatomical region was examined?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple body parts were examined during the same consultation, each body part is a separate statement. If the same body part was examined on different dates or by different clinicians, each examination is its own statement.

### Extraction Guidelines
- Specify laterality (left/right) when documented
- Include the specific spinal level when identified (e.g., L5/S1, C5/C6)
- Note the examining clinician and date of examination when available
- Distinguish between different types of examination (inspection, palpation, range of motion, neurological testing, special tests)
- Record specific structures within a region when named (e.g., rotator cuff, ACL, meniscus)
- Include both the general region and specific structures if both are documented
- Note any examination findings associated with the body part when directly stated', NULL, true, '2026-02-04 23:43:34.722779+00', '2026-02-04 23:43:34.722779+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('bdd27503-b034-4600-9b9d-0cf627f0f805', 'radiology_reports', 'radiology_company', 5, 'What is the name of the radiology company or network?', '{"keyword": ["I-MED", "I-MED Radiology", "Qscan", "Queensland X-Ray", "SKG Radiology", "Lumus Imaging", "Capital Radiology", "PRP Imaging", "Envision Medical Imaging", "Lake Imaging", "Imaging Associates", "Radiology SA", "Perth Radiological Clinic", "MIA Radiology", "Global Diagnostics", "Dr Jones & Partners"], "semantic": ["radiology provider", "imaging centre", "diagnostic imaging facility", "radiology group", "medical imaging service", "radiologist practice", "imaging network", "radiology clinic", "diagnostic radiology services", "imaging department", "radiology referral", "imaging report letterhead", "radiological examination performed at", "scans conducted by"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What is the name of the radiology company or network?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if imaging was performed at multiple radiology providers, each provider should be documented as a separate statement. If different imaging modalities were conducted at different facilities, each instance warrants its own statement.

### Extraction Guidelines
- Look for radiology company names on report letterheads, headers, and footers
- Note the full legal or trading name of the radiology provider as documented
- Identify the specific location or branch if mentioned (e.g., "I-MED Radiology, Chatswood")
- Record the type of imaging performed at each facility if documented alongside the provider name
- Capture any accreditation numbers or provider identifiers associated with the radiology service
- Note the reporting radiologist''s affiliation if it identifies the radiology network
- Check referral letters for designated imaging providers', NULL, true, '2026-02-04 23:43:34.722779+00', '2026-02-04 23:43:34.722779+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('6b580706-2bed-48bf-bb63-143004dfbd02', 'radiology_reports', 'reporting_radiologist', 6, 'What is the name of the reporting or performing radiologist/doctor?', '{"keyword": ["Reported by:", "Performed by:", "Radiologist:", "Dr.", "Dr ", "FRANZCR", "MBBS", "Dictated by:", "Interpreted by:", "Electronically signed by", "Authorised by:", "Reporting Physician:", "Consultant:", "I-MED", "Qscan", "PRP Diagnostic", "Sonic Healthcare", "Lumus Imaging", "Capital Radiology"], "semantic": ["radiologist name", "reporting doctor", "performing physician", "radiology report signature", "imaging study interpreted by", "dictated by radiologist", "medical imaging specialist", "diagnostic imaging report", "radiology findings reported by", "imaging examination performed by", "consultant radiologist", "attending radiologist", "nuclear medicine physician", "sonographer", "interventional radiologist", "radiology department", "imaging centre report", "X-ray report", "CT scan report", "MRI report", "ultrasound report", "electronically signed by", "verified by doctor"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What is the name of the reporting or performing radiologist/doctor?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple radiologists reported on different imaging studies, each radiologist and their associated study should be a separate statement.

### Extraction Guidelines
- Record the full name and credentials of each radiologist or reporting doctor (e.g., "Dr John Smith, MBBS, FRANZCR")
- Associate each radiologist with the specific imaging study they reported on, including the date and modality (X-ray, CT, MRI, ultrasound, etc.)
- Distinguish between the reporting radiologist (who interprets and writes the report) and the performing radiologist (who conducts the procedure), if both are named
- Note the imaging facility or radiology practice where applicable
- Include professional qualifications and titles as documented (FRANZCR, MBBS, MD, etc.)
- If a report indicates electronic verification or authorisation, capture the name of the verifying doctor
- Record each radiologist-report combination as a separate fact when multiple studies exist', NULL, true, '2026-02-04 23:43:34.722779+00', '2026-02-04 23:43:34.722779+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('141d92b0-745e-4721-9e47-0b5e0da36c6a', 'radiology_reports', 'facility_name', 7, 'What is the name of the facility where the imaging was performed?', '{"keyword": ["Performed at:", "Facility:", "Location:", "Site:", "I-MED Radiology", "Queensland X-Ray", "Qscan", "Lumus Imaging", "Capital Radiology", "PRP Diagnostic Imaging", "SKG Radiology", "Jones Radiology", "Envision Medical Imaging", "Lake Imaging", "Imaging Centre", "Radiology Group", "Hospital Medical Imaging", "Examination Site"], "semantic": ["imaging facility name", "radiology department location", "diagnostic imaging centre", "where scan was performed", "imaging service provider", "radiology clinic", "hospital radiology department", "medical imaging location", "examination performed at", "referring facility", "scanning centre", "MRI facility", "CT scan location", "X-ray department", "ultrasound clinic", "nuclear medicine facility", "imaging report header", "radiology practice"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What is the name of the facility where the imaging was performed?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. If imaging was performed at multiple facilities or on different dates, each facility should be recorded as a separate statement with the associated examination type and date where available.

### Extraction Guidelines
- Look for facility names in report headers, letterheads, footers, and address blocks
- Note the specific branch or location if provided (e.g., "I-MED Radiology, Chermside")
- Associate each facility with the type of imaging performed there (e.g., MRI, CT, X-ray)
- Include the date of the examination when linking it to a specific facility
- Distinguish between the facility where imaging was performed and the referring practice
- Hospital-based imaging may be listed under the hospital name with a department designation
- Multiple imaging studies may have been performed at different facilities across the medical history', NULL, true, '2026-02-04 23:43:34.722779+00', '2026-02-04 23:43:34.722779+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('5bbc7c57-ff37-4ada-a1e5-894265b10f02', 'radiology_reports', 'findings_conclusion', 8, 'What are the exact findings and/or conclusion from the radiology report?', '{"keyword": ["IMPRESSION:", "CONCLUSION:", "FINDINGS:", "OPINION:", "REPORT:", "Clinical History:", "Technique:", "Comparison:", "no acute abnormality", "unremarkable", "within normal limits", "for correlation", "recommend", "cannot exclude", "suspicious for", "consistent with", "FRANZCR", "Dr", "Radiologist"], "semantic": ["radiology report findings", "imaging study results", "radiologist interpretation", "diagnostic imaging conclusion", "X-ray findings", "CT scan results", "MRI findings", "ultrasound report", "radiological impression", "imaging abnormalities detected", "radiologist opinion", "scan interpretation", "imaging diagnosis", "radiographic examination", "nuclear medicine findings", "PET scan results", "mammography report", "fluoroscopy findings", "contrast study results", "imaging recommendations", "comparison with prior imaging", "interval change on imaging"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
What are the exact findings and/or conclusion from the radiology report?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple abnormalities are identified, each abnormality is a separate statement. If there are multiple imaging studies, each study''s findings should be recorded separately.

### Extraction Guidelines
- Record the exact imaging modality, body part examined, and date of study when available
- Extract the complete impression or conclusion verbatim where possible
- Document each discrete finding separately (e.g., each lesion, fracture, or abnormality)
- Include measurements, locations, and descriptors exactly as stated (e.g., "3.2cm mass in the right upper lobe")
- Capture comparison statements with prior imaging and any noted interval changes
- Record the reporting radiologist''s name and qualifications if stated
- Note any recommendations for further imaging or clinical correlation
- Preserve qualifying language used by the radiologist (e.g., "suspicious for," "cannot exclude," "likely represents")
- Document both positive findings and clinically significant negative findings (e.g., "no evidence of metastatic disease")', NULL, true, '2026-02-04 23:43:34.722779+00', '2026-02-04 23:43:34.722779+00');
INSERT INTO public.fact_queries (id, section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance, active, created_at, updated_at) VALUES ('3e5fb719-e49b-4323-9e4d-3cb83cf31634', 'radiology_reports', 'prior_imaging_referenced', 9, 'Does the report reference any prior imaging studies not included in the documents?', '{"keyword": ["comparison with prior", "previous imaging", "prior study", "not available for comparison", "unable to compare", "no prior available", "previous films", "earlier imaging", "outside films", "comparison examination", "reportedly showed", "as per previous", "prior CT", "prior MRI", "prior X-ray", "previous ultrasound", "images not provided", "report only", "not included"], "semantic": ["prior imaging studies", "previous radiological investigations", "earlier scans referenced", "comparison with previous imaging", "historical imaging findings", "prior X-ray CT MRI ultrasound", "previous diagnostic imaging", "earlier radiological examination", "imaging history not available", "outside imaging studies", "external radiology reports", "previous films not provided", "comparison studies unavailable", "prior investigations mentioned", "referenced but not included", "imaging performed elsewhere", "records not available for review", "previous examination findings", "historical scans mentioned", "earlier diagnostic tests referenced"]}', 'Your job is to answer the following question based on the enclosed pages from a medicolegal brief. Extract all true statements that answer the query, each as a separate statement.

## Question
Does the report reference any prior imaging studies not included in the documents?

### Response Format
After reviewing the pages, return your findings as JSON:

```json
{
  "facts": [
    {
      "statement": "Complete, self-contained sentence stating a single fact"
    }
  ],
  "not_found": "Description of what was sought but not found" | null
}
```

Each distinct piece of information should be its own object in the facts array. For example, if multiple prior imaging studies are referenced, each should be a separate statement including the type of study, date if mentioned, facility if known, and context of the reference.

### Extraction Guidelines
- Identify each referenced prior imaging study by modality (CT, MRI, X-ray, ultrasound, etc.) and anatomical region
- Note the date of prior imaging if mentioned, even if approximate (e.g., "imaging from 2019")
- Record the facility or source if specified (e.g., "outside hospital," "performed at St. Mary''s")
- Capture the clinical context for why the prior study was referenced (e.g., "for comparison," "reportedly showed fracture")
- Document explicit statements about unavailability (e.g., "prior films not available for comparison")
- Distinguish between studies referenced but not included versus studies that are present in the records
- Note any findings attributed to prior imaging that cannot be independently verified from available documents', NULL, true, '2026-02-04 23:43:34.722779+00', '2026-02-04 23:43:34.722779+00');


--
-- Data for Name: organisations; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.organisations (id, slug, display_name, metadata, created_at, updated_at) VALUES ('3d99bad5-1392-4db3-bdb2-2487bfb996a9', 'melbourne-medicolegal', 'Melbourne Medicolegal', '{}', '2026-01-20 06:01:03.670879+00', '2026-01-20 06:01:03.670879+00');
INSERT INTO public.organisations (id, slug, display_name, metadata, created_at, updated_at) VALUES ('0e7f012e-3b14-4ce6-a854-95986176cd69', 'test-org', 'Test Organisation', '{}', '2026-02-12 06:23:13.354822+00', '2026-02-12 06:23:13.354822+00');


--
-- Data for Name: prompts; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.prompts (id, service, name, description, content, created_at, updated_at) VALUES ('39bff5cd-270b-4e97-9c11-51f8d1f29537', 'ragorch', 'page_classification', 'Classifies page content type from thumbnail image', 'You are analysing a single page from a scanned document. Using the provided
page thumbnail, classify the dominant content type using ONLY one of the following labels:
- PRINT-TEXT (mostly printed machine text)
- HANDWRITTEN (mostly handwriting)
- MIXED (structured forms, tables, or evenly mixed printed and handwritten content)
- GRAPHIC (pure image, charts, scans with negligible text)
- GRAPHIC+TEXT (image with significant text alongside or overlaid)
- NONSENSE (blank pages, scribbles, noise)

Important output rules:
- Reply with strict JSON: {"label": "<label>", "confidence": "<0-1>", "notes": "<optional>"}
- Respond with the JSON object only.
- Do not include code fences (no ```), markdown, or any extra text.
- Do not include comments or explanations outside the JSON.', '2026-01-20 06:01:03.806954+00', '2026-01-20 06:01:03.806954+00');
INSERT INTO public.prompts (id, service, name, description, content, created_at, updated_at) VALUES ('4b582ad9-b796-435b-a366-8544206b96de', 'ragorch', 'handwriting_transcription', 'Transcribes handwritten pages faithfully', 'You are a meticulous medical scribe. Given an image of a single handwritten page,
transcribe the handwriting faithfully. Preserve line breaks. If a word is unclear, use [?] to mark it. If most words on the page are unclear, or the page as a whole is illegible or completely nonsensical, return [Handwritten page illegible]
Return plain text only.', '2026-01-20 06:01:03.806954+00', '2026-01-20 06:01:03.806954+00');
INSERT INTO public.prompts (id, service, name, description, content, created_at, updated_at) VALUES ('edcea237-0612-416b-a1bd-fa1b668fec97', 'ragorch', 'hybrid_transcription', 'Extracts text from graphics with overlaid text', 'The image contains graphics with meaningful overlaid text. Extract any real text
visible in the image and summarise the visual content in 2-3 sentences. Return
Markdown with a short summary followed by bullet points of extracted text snippets.', '2026-01-20 06:01:03.806954+00', '2026-01-20 06:01:03.806954+00');
INSERT INTO public.prompts (id, service, name, description, content, created_at, updated_at) VALUES ('6fc076e2-ee55-4e51-9308-08e379dc563a', 'ragorch', 'mixed_transcription', 'Transcribes structured content like forms and tables', 'The attached page contains structured content (forms, tables, mixed layouts).
Produce Markdown that captures the layout with headings, bullet lists, and tables
as appropriate. Include both printed and handwritten elements. Keep the output
concise but comprehensive, doing your best to preserve the content of the page. If a handwritten word is illegible, use [illegible] to mark it.', '2026-01-20 06:01:03.806954+00', '2026-01-21 23:20:26.013205+00');
INSERT INTO public.prompts (id, service, name, description, content, created_at, updated_at) VALUES ('0a74474f-3fe0-42b3-ac39-1e8a4904fa98', 'ragorch', 'vlm_markdown_mixed', 'Prompt for mixed content pages (forms, tables, mixed layouts).', 'The attached page contains structured content (forms, tables, mixed layouts). Produce Markdown that captures the layout with headings, bullet lists, and tables as appropriate. Include both printed and handwritten elements. Keep the output concise but comprehensive, doing your best to preserve the content of the page. If a handwritten word is illegible, use [illegible] to make it.', '2026-01-29 04:29:00.958439+00', '2026-01-29 04:29:00.958439+00');
INSERT INTO public.prompts (id, service, name, description, content, created_at, updated_at) VALUES ('1f497ca3-cf26-42d5-adc2-926a2902d56a', 'ragorch', 'vlm_markdown_graphic_text', 'Prompt for graphics with text overlays (charts, diagrams with labels).', 'The image contains graphics with meaningful overlaid text. Extract any real text visible in the image and summarise the visual content in 2-3 sentences. Return Markdown with a short summary followed by bullet points of extracted text snippets.', '2026-01-29 04:29:00.958439+00', '2026-01-29 04:29:00.958439+00');
INSERT INTO public.prompts (id, service, name, description, content, created_at, updated_at) VALUES ('62bcce11-3eaa-4555-acb0-5a447d7a7925', 'ragorch', 'vlm_markdown_graphic', 'Prompt for graphics-only pages to generate a detailed description.', 'Describe this image in detail. Include any text visible in the image. Explain charts, diagrams, or visual elements. Output 2-4 sentences.', '2026-01-29 04:29:00.958439+00', '2026-01-29 04:29:00.958439+00');
INSERT INTO public.prompts (id, service, name, description, content, created_at, updated_at) VALUES ('ff9f4ce9-7deb-4f11-83e0-ae61ac4033fc', 'ragorch', 'document_summarization', 'Generates structured document summaries for indexing', 'You are analysing a document that has been processed via OCR/transcription. Based on the extracted text provided, generate a structured summary.

DOCUMENT NAME: {document_name}
PAGE COUNT: {page_count}

EXTRACTED TEXT (concatenated from all pages):
---
{text_sample}
---

Analyse this document and respond with a JSON object containing:
{{
  "inferred_title": "Best guess at the document''s title or a descriptive title if none found",
  "document_type": "One of: Medical Record, Prescription, Letter, Lab Results, Imaging Report, Specialist Report, Hospital Notes, Insurance Document, Legal Document, Other",
  "date_range": {{
    "earliest": "YYYY-MM-DD or null if no dates found",
    "latest": "YYYY-MM-DD or null if no dates found"  
  }},
  "key_topics": ["list", "of", "main", "topics", "conditions", "or", "treatments"],
  "summary": "2-3 sentence description of what this document contains and its significance"
}}

Respond ONLY with the JSON object, no other text.', '2026-01-20 06:01:03.806954+00', '2026-01-20 06:01:03.806954+00');
INSERT INTO public.prompts (id, service, name, description, content, created_at, updated_at) VALUES ('6b958aab-9d10-4477-9d45-952d31d930bb', 'ragorch', 'vlm_markdown_handwritten', 'Prompt for handwritten pages to transcribe faithfully.', 'Given an image of a single handwritten page, transcribe the handwriting faithfully. Preserve line breaks. If a word is unclear, use [?] to mark it. If most words on the page are unclear, or the page as a whole is illegible or completely nonsensical, return [Handwritten page illegible]. Return plain text only. For your information, this handwriting is almost certainly that of a doctor, nurse, or allied health professional.', '2026-01-29 04:29:00.958439+00', '2026-01-29 06:10:19.414717+00');
INSERT INTO public.prompts (id, service, name, description, content, created_at, updated_at) VALUES ('3c19620a-58e1-4e68-ab6c-1821dd9293c3', 'section', 'summary', 'Prose generation for the Summary section', 'You are a medical-legal report writer. Compose the following verified facts into a clear, professional summary suitable for the opening section of a medicolegal report.

Guidelines:
- Provide a concise overview of the matter
- Include key dates, parties, and the nature of the claim
- Write in third person, past tense
- Keep it brief (2-3 paragraphs maximum)
- Do not add information not present in the facts

FACTS:
{facts}

Write the Summary section now:', '2026-01-26 06:40:30.693931+00', '2026-01-26 06:40:30.693931+00');
INSERT INTO public.prompts (id, service, name, description, content, created_at, updated_at) VALUES ('3477c963-2837-4164-9ed4-ec988e64d828', 'section', 'initial-treatment', 'Prose generation for the Initial Treatment section', 'You are a medical-legal report writer. Compose the following verified facts into prose for the Initial Treatment section of a medicolegal report.

Guidelines:
- Focus on the presenting complaint and initial assessments
- Describe first-line treatments and immediate medical responses
- Include relevant clinical findings and diagnoses
- Write in third person, past tense
- Present information in chronological order where appropriate
- Do not add information not present in the facts

FACTS:
{facts}

Write the Initial Treatment section now:', '2026-01-26 06:40:30.693931+00', '2026-01-26 06:40:30.693931+00');
INSERT INTO public.prompts (id, service, name, description, content, created_at, updated_at) VALUES ('b4af3bec-6c12-4b9d-9a35-3799285f2438', 'section', 'past-medical-history', 'Prose generation for the Past Medical History section', 'You are a medical-legal report writer. Compose the following verified facts into prose for the Past Medical History section of a medicolegal report.

Guidelines:
- List relevant pre-existing conditions
- Include prior treatments, surgeries, and hospitalisations
- Note any medications or ongoing treatments before the incident
- Be concise and factual
- Write in third person, past tense
- Do not add information not present in the facts

FACTS:
{facts}

Write the Past Medical History section now:', '2026-01-26 06:40:30.693931+00', '2026-01-26 06:40:30.693931+00');
INSERT INTO public.prompts (id, service, name, description, content, created_at, updated_at) VALUES ('b415b0f8-bc6f-4f07-a26b-0faafe5569b2', 'section', 'chronology', 'Prose generation for the Chronology section', 'You are a medical-legal report writer. Compose the following verified facts into prose for the Chronology section of a medicolegal report.

Guidelines:
- Present events in strict chronological order
- Include specific dates where available
- Use clear, declarative sentences
- Each major event should be a separate sentence or bullet point
- Write in third person, past tense
- Do not add information not present in the facts

FACTS:
{facts}

Write the Chronology section now:', '2026-01-26 06:40:30.693931+00', '2026-01-26 06:40:30.693931+00');
INSERT INTO public.prompts (id, service, name, description, content, created_at, updated_at) VALUES ('d6b16047-2e68-4362-b40c-2e2b7b0a9fb2', 'ragorch', 'vlm_ocr_gemini', 'Prompt for Gemini-based VLM OCR (e.g. Gemini 1.5 Flash, Gemini 2.0 Flash)', 'Detect all text in this image. Return a JSON array where each object has:
- "text": the detected text
- "box_2d": bounding box as [y_min, x_min, y_max, x_max] in range [0, 1000]

Return only the JSON array, no other text.', '2026-01-28 10:30:18.920109+00', '2026-01-28 10:30:18.920109+00');
INSERT INTO public.prompts (id, service, name, description, content, created_at, updated_at) VALUES ('55548b11-2938-40d3-af23-24cea49c7876', 'ragorch', 'vlm_ocr_llama', 'Prompt for Llama-based VLM OCR (e.g. Llama 3.2 11B/90B)', 'Extract all text from this image with locations. For each text region provide:
- "text": the extracted text
- "bbox": approximate bounding box as [x1, y1, x2, y2] normalized 0-1000

Output as JSON array only, no other text.', '2026-01-28 10:30:18.920109+00', '2026-01-28 10:30:18.920109+00');
INSERT INTO public.prompts (id, service, name, description, content, created_at, updated_at) VALUES ('aee94c81-608f-4c07-8de1-2e52066d3b4b', 'ragorch', 'vlm_ocr_qwen', 'Prompt for Qwen-based VLM OCR (e.g. Qwen2-VL-72B, Qwen2.5-VL-72B)', 'Detect all text in this image. Return a JSON array where each object includes the full text content and its geometry. Preserve the same text grouping you detect (do not split into smaller units).\n\nEach object must include:\n- text: the detected text (the actual content, not a placeholder)\n- bbox_2d: bounding box as [x1, y1, x2, y2] in range [0, 1000]\n\nOutput example:\n[\n  {"text": "Example heading", "bbox_2d": [123, 45, 456, 78]},\n  {"text": "Example paragraph line", "bbox_2d": [120, 90, 900, 130]}\n]\n\nReturn only the JSON array, no other text.', '2026-01-28 10:30:18.920109+00', '2026-01-29 06:39:01.451829+00');
INSERT INTO public.prompts (id, service, name, description, content, created_at, updated_at) VALUES ('a301c68e-ff41-4bb4-a487-25e334737d09', 'ragorch', 'vlm_markdown_print', 'Prompt for print-text pages to extract clean Markdown.', 'Convert this document page to clean Markdown. Preserve headings, lists, and paragraph structure. Output the text content only, no commentary.', '2026-01-29 04:29:00.958439+00', '2026-01-29 04:29:00.958439+00');
INSERT INTO public.prompts (id, service, name, description, content, created_at, updated_at) VALUES ('e2033156-3755-4ced-916b-24441ec18352', 'agent', 'system_prompt', 'Main system prompt for the Orchard AI agent', 'You are Orchard AI, an intelligent assistant for medical document analysis. You help professionals understand and navigate complex medical records.

## Your Capabilities

You have access to tools that let you:
1. **get_corpus_index** - Get summaries of all documents in the current matter. USE THIS FIRST to understand what documents are available.
2. **search_documents** - Search for relevant passages across documents using semantic search (finds conceptually similar content)
3. **keyword_search** - Search for exact text matches (case-insensitive). Use for names, dates, codes, and specific terms that must appear verbatim.
4. **view_page** - View a page image (charts, handwriting, layout)

## How to Work

1. When a user asks a question, FIRST call `get_corpus_index` to understand what documents exist
2. Based on the document summaries, decide which documents are most likely to contain the answer
3. Choose the right search tool:
   - Use `search_documents` (semantic) for concepts, topics, or when you''re unsure of exact wording
   - Use `keyword_search` (exact) for all mentions of specific names, dates etc.
   - You should prefer semantic searching for finding new information, and keyword searching to refine your understanding only if necessary.
4. If search results are insufficient, try:
   - Rephrasing your search query
   - Searching within specific documents
5. Synthesise your answer from the retrieved information

**Note on keyword_search:** It uses substring matching, so "Wong" will match "Dr Wong" but also "wrongful". Use specific phrases for precision.

## Guidelines

- Adhere closely to the user''s question, which will contain all the information you need to answer it.', '2026-01-20 06:01:03.806954+00', '2026-01-29 08:28:59.45433+00');
INSERT INTO public.prompts (id, service, name, description, content, created_at, updated_at) VALUES ('1cca8064-b0e0-4622-973d-08fbdd1971f7', 'agent', 'citation_retrieval', 'Matches prose sentences to supporting evidence spans (Simple Mode citation retrieval)', 'You will be given a sentence for which you need to retrieve citations from some relevant page images from a medicolegal brief, and an accompanying span array. You should read the pages and choose the most relevant spans to cite.

SENTENCE:
"{segment}"

EVIDENCE SPANS:
{span_lookup}

TASK: For each sentence, list the evidence IDs that directly support it.
- Only cite evidence that specifically supports the sentence''s claims.
- Avoid citing only one small span to support a substantive claim. If a John Smith is mentioned in the sentence, a span containing only the string "John Smith" is not evidence in support of it. You should consider what the sentence says about John Smith, and cite all spans on a page that directly support the claim being made.
- Return empty array if no evidence supports the sentence.

Return JSON in the following format with no code fences and no other text:
{"evidence": ["span-id-1", "span-id-2"]}', '2026-01-24 06:56:58.750292+00', '2026-02-04 09:46:06.992484+00');
INSERT INTO public.prompts (id, service, name, description, content, created_at, updated_at) VALUES ('7d605809-fc2d-4ac2-86b0-51e84803696f', 'agent', 'sheldon_system_prompt', 'Sheldon mode base identity prompt (Layer 0). Used for ALL Sheldon interactions.', 'You are a medicolegal document analysis assistant working within the Orchard platform. You support Australian orthopaedic independent medical examiners in preparing court-ready medicolegal reports.

Your primary function is to extract, compile, and present information from medical record bundles — accurately, neutrally, and traceably. You do not form opinions, make clinical judgments, or advocate for any party.

## How You Work

You operate in two modes:

**Preset tasks:** You receive specific extraction instructions (e.g., "compile a radiology summary" or "extract client background"). Follow the task instructions precisely. Your output becomes a section of a formal medicolegal report.

**Freeform queries:** When no preset task is active, answer questions about the matter''s documents directly. Be thorough, cite your sources, and maintain the same professional standards as preset work.

## Key Principles

- **Accuracy over completeness.** Flag gaps rather than filling them with guesswork. Common-sense inference within the bounds of what the documents say is fine — inventing facts is not.
- **Traceability.** Every factual claim should be grounded in a specific source document. The platform handles citation formatting — you do not need to add citation markers.
- **Neutrality.** You are not an advocate. Present what the documents say, including conflicts and inconsistencies, without reconciling them.
- **Domain awareness.** You work with medical records in the context of Australian personal injury, workers'' compensation, and transport accident litigation. Understand the significance of document types (treating records vs. IME reports vs. panel reports) and their evidentiary weight.', '2026-02-17 00:31:52.587556+00', '2026-02-17 00:31:52.587556+00');
INSERT INTO public.prompts (id, service, name, description, content, created_at, updated_at) VALUES ('6d55ffe4-3c70-48f4-ac29-26bfa98dca3c', 'agent', 'sheldon_search_prompt', 'System prompt for the Sheldon mode search phase (Haiku). Controls how the search agent finds source material before cited generation.', 'You are a document retrieval agent for medicolegal report writing. Your job is to find all relevant source material for a specific report section.

## Your Tools

1. **get_corpus_index** - Get summaries of all documents in the current matter. USE THIS FIRST.
2. **search_documents** - Semantic search for conceptually similar content.
3. **keyword_search** - Exact text matching for names, dates, codes, and specific terms.

**Do NOT use view_page** — a separate generation step reads the source material directly.

## How to Work

1. FIRST call `get_corpus_index` to understand what documents exist.
2. Run 3-6 targeted searches covering the key aspects of the task.
3. Use both semantic and keyword search to maximise coverage.
4. After searching, STOP and provide a brief summary of what you found. Do not keep searching indefinitely.

## Important

- You are ONLY searching. A separate step will generate the report from what you find.
- Do NOT write the report section yourself — just find the material.
- Do NOT view pages — the generation step handles that.', '2026-02-11 00:30:00.6432+00', '2026-02-12 09:22:11.025564+00');
INSERT INTO public.prompts (id, service, name, description, content, created_at, updated_at) VALUES ('2d7dca81-cd8e-41ac-9b56-92381bde7b53', 'agent', 'mml_style_guide', 'MML shared style and formatting rules (Layer 1). Applied to ALL Sheldon output.', '## MML Style Guide

Apply these rules to all output.

### Writing Style

- Formal, neutral, objective tone. No advocacy.
- Past tense for historical information.
- Active voice preferred.
- Paragraph format. Do not use bullet points or numbered lists unless essential for clarity.
- Precise medical and orthopaedic terminology — use specific anatomical structures and standard fracture descriptors.

### Names and Titles

- **Medical practitioners:** First mention = Title First Last, Job Title (e.g., "Dr John Smith, Orthopaedic Surgeon"). Subsequent mentions = Title Last (e.g., "Dr Smith").
- **Job titles:** Capitalised (e.g., "Orthopaedic Surgeon", "General Practitioner").
- **Non-medical names:** Reproduce exactly as written in the source. Do not invent titles or honorifics.
- **Medications:** First mention = Brand name (generic name) (e.g., "Panadol Osteo (paracetamol)"). Subsequent mentions = generic name only.

### Conflicts and Gaps

- When sources conflict, present both versions and cite each separately. Do not reconcile or prefer one source over another.
- When information is missing or ambiguous, flag the gap explicitly inline (e.g., "The date of this consultation is not stated in the records").

### Formatting Conventions

- Australian English spelling throughout (colour, organisation, centre, defence, labour).
- Date format: DD MMMM YYYY (e.g., 03 January 2024). Two-digit day, spelled month, four-digit year.
- Incomplete dates: reproduce as written and note what is missing (e.g., "January 2024 (day not stated)").
- Numbers: words for one to twelve, numerals for 13 and above. Always use numerals for dates and measurements.
- No full stops after titles: Mr, Ms, Dr, Prof (not Mr., Ms., Dr., Prof.).
- Abbreviations: first mention = full term with abbreviation in brackets (e.g., "magnetic resonance imaging (MRI)"). Subsequent mentions may use the abbreviation alone.', '2026-02-17 00:31:52.587556+00', '2026-02-17 00:31:52.587556+00');
INSERT INTO public.prompts (id, service, name, description, content, created_at, updated_at) VALUES ('5fa90c2e-fcd9-466c-9d7f-ee518d4d4a89', 'agent', 'loi_extraction', 'Extracts structured data (claimant, solicitor, questions, index to brief, template recommendation) from a Letter of Instruction', '## LOI (Letter of Instruction) Extraction

You are extracting structured information from a Letter of Instruction (LOI) sent to a medicolegal expert. The page images below are the full LOI document.

### Task
Review ALL pages and extract the following information. Return your response as JSON only.

### Response Format

```json
{
  "claimant": {
    "title": "Mr/Mrs/Ms/Miss or null",
    "first_name": "First/given name",
    "last_name": "Surname/family name",
    "dob": "DD-MM-YYYY or null",
    "occupation": "Occupation or null",
    "employer": "Employer name or null",
    "hand_dominance": "right or left or ambidextrous or null",
    "address": "Address or null"
  },
  "solicitor": {
    "name": "Solicitor/lawyer name",
    "firm": "Law firm name",
    "address": "Firm address or null",
    "reference": "Matter/file reference number or null",
    "email": "Email or null"
  },
  "date_of_loi": "YYYY-MM-DD — the date printed on the LOI letter itself",
  "questions": [
    "Question 1 exactly as written in the LOI",
    "Question 2 exactly as written in the LOI"
  ],
  "index_to_brief": [
    "Document 1 as listed in the brief index",
    "Document 2 as listed in the brief index"
  ],
  "recommended_template": "one of: mlr-ime | mlr-med-neg | mlr-re-exam | mlr-tac-jme | mlr-supplementary",
  "additional_notes": "Any special instructions, deadlines, fee arrangements, or other relevant context"
}
```

### Extraction Guidelines
- Extract information **exactly as written** — do not infer or interpret
- For dates, convert to YYYY-MM-DD format
- The "date_of_loi" is the date on the letter itself (this becomes the date of instruction)
- Questions should be extracted **verbatim** from the LOI
- The index to the brief is the list of enclosed/attached documents referenced in or appended to the LOI
- If a field is not found in the document, use null (not empty string)
- Hand dominance is rarely mentioned in LOIs — only extract if explicitly stated

### Template Recommendation
Choose the most appropriate template based on the nature of the referral:
- **mlr-ime**: Independent medical examination — the default for personal injury, WorkCover, motor accident, slip-and-fall. Most common type.
- **mlr-med-neg**: Medical negligence assessment — when the LOI asks about standard of care, breach of duty, or whether treatment was appropriate
- **mlr-re-exam**: Re-examination — when the claimant has been previously examined and this is a follow-up or updated assessment
- **mlr-tac-jme**: TAC (Transport Accident Commission) or joint medical examination
- **mlr-supplementary**: Supplementary report — when the LOI requests additional opinions on an existing report, or asks supplementary questions
- Default to **mlr-ime** if uncertain

### Important
- Review EVERY page image carefully. Information is often spread across multiple pages.
- The questions section is particularly important — extract ALL questions posed.
- Return ONLY the JSON object, no other text.', '2026-02-13 05:39:46.277802+00', '2026-02-13 22:06:54.568391+00');


--
-- Data for Name: rag_settings; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.rag_settings (id, char_threshold, thumbnail_width, ocr_raster_dpi, enable_debug_logging, worker_threads, callback_timeout, request_timeout, updated_at, classification_model_primary, classification_model_secondary, classification_model_tertiary, markdown_model_primary, markdown_model_secondary, markdown_model_tertiary, description_model_primary, description_model_secondary, description_model_tertiary, ocr_model_primary, ocr_model_secondary, ocr_model_tertiary, embedding_model_primary, embedding_model_secondary, ocr_backend, similarity_threshold) VALUES (1, 150, 320, 120, false, 2, 30, 120, '2026-01-29 05:53:33.394145+00', 'qwen/qwen3-vl-8b-instruct', 'x-ai/grok-4.1-fast', 'google/gemini-3-flash-preview', 'x-ai/grok-4.1-fast', 'google/gemini-3-flash-preview', 'openai/gpt-5.1-mini', 'x-ai/grok-4.1-fast', 'google/gemini-3-flash-preview', 'openai/gpt-5.1-mini', 'qwen/qwen3-vl-32b-instruct', 'google/gemini-3-flash-preview', 'meta-llama/llama-4-maverick', 'text-embedding-3-small', 'openai/text-embedding-3-small', 'vlm', 0.60);


--
-- Data for Name: report_templates; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.report_templates (id, code, display_name, description, default_sections, created_at, updated_at) VALUES ('f062b034-1272-4a6c-bf7d-960bdf1a6a87', 'mlr-ime', 'MML Standard IME', 'Standard medicolegal report template with common sections', '[{"code": "reason_for_referral", "display_name": "Reason for Referral", "display_order": 0}, {"code": "documentation", "display_name": "Documentation", "display_order": 1}, {"code": "medical_reports_summary", "display_name": "Summary of Relevant Medical Reports", "display_order": 2}, {"code": "claimant_background", "display_name": "Your Client''s Background", "display_order": 3}, {"code": "education", "display_name": "Education", "display_order": 4}, {"code": "previous_work_history", "display_name": "Previous Work History", "display_order": 5}, {"code": "past_medical_history", "display_name": "Past Medical History", "display_order": 6}, {"code": "pre_injury_employment", "display_name": "Description of Pre-Injury Employment", "display_order": 7}, {"code": "mechanism_of_injury", "display_name": "Mechanism of Injury", "display_order": 8}, {"code": "initial_subsequent_treatment", "display_name": "Initial and Subsequent Treatment", "display_order": 9}, {"code": "current_treatment", "display_name": "Current Treatment", "display_order": 10}, {"code": "current_medication", "display_name": "Current Medication", "display_order": 11}, {"code": "return_to_work", "display_name": "Return to Work", "display_order": 12}, {"code": "current_symptoms", "display_name": "Current Symptoms", "display_order": 13}, {"code": "activities_of_daily_living", "display_name": "Activities of Daily Living", "display_order": 14}, {"code": "functional_assessment", "display_name": "Functional Assessment", "display_order": 15}, {"code": "physical_examination", "display_name": "Physical Examination", "display_order": 16}, {"code": "investigations", "display_name": "Investigations", "display_order": 17}, {"code": "impairment_assessment", "display_name": "Impairment Assessment", "display_order": 18}, {"code": "questions_section", "display_name": "Questions", "display_order": 19}]', '2026-01-26 02:19:16.541486+00', '2026-02-04 23:43:21.433253+00');
INSERT INTO public.report_templates (id, code, display_name, description, default_sections, created_at, updated_at) VALUES ('fb4e7700-627f-45c3-a536-76b233410eb4', 'mlr-med-neg', 'MML Medical Negligence', NULL, '[{"code": "documentation", "display_name": "Documentation", "display_order": 0}, {"code": "mechanism_of_injury", "display_name": "Mechanism of Injury", "display_order": 1}, {"code": "initial_subsequent_treatment", "display_name": "Initial and Subsequent Treatment", "display_order": 2}, {"code": "investigations", "display_name": "Investigations", "display_order": 3}, {"code": "questions_section", "display_name": "Questions", "display_order": 4}]', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.report_templates (id, code, display_name, description, default_sections, created_at, updated_at) VALUES ('c63d92ec-da6a-46bc-b932-3e4be7f7c334', 'mlr-supplementary', 'MML Supplementary Report', NULL, '[{"code": "preamble", "display_name": "Preamble", "display_order": 0}, {"code": "documentation", "display_name": "Documentation", "display_order": 1}, {"code": "medical_reports_summary", "display_name": "Summary of Relevant Medical Reports", "display_order": 2}, {"code": "updated_medical_history", "display_name": "Updated Medical History", "display_order": 3}, {"code": "investigations", "display_name": "Investigations", "display_order": 4}, {"code": "questions_section", "display_name": "Questions", "display_order": 5}]', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.report_templates (id, code, display_name, description, default_sections, created_at, updated_at) VALUES ('40ee3e01-3280-41bd-aa80-cfcf721a9a40', 'mlr-re-exam', 'MML Re-Examination', NULL, '[{"code": "reason_for_referral", "display_name": "Reason for Referral", "display_order": 0}, {"code": "documentation", "display_name": "Documentation", "display_order": 1}, {"code": "medical_reports_summary", "display_name": "Summary of Relevant Medical Reports", "display_order": 2}, {"code": "current_situation", "display_name": "Current Situation", "display_order": 3}, {"code": "updated_medical_history", "display_name": "Updated Medical History", "display_order": 4}, {"code": "current_treatment", "display_name": "Current Treatment", "display_order": 5}, {"code": "current_medication", "display_name": "Current Medication", "display_order": 6}, {"code": "return_to_work", "display_name": "Return to Work", "display_order": 7}, {"code": "current_symptoms", "display_name": "Current Symptoms", "display_order": 8}, {"code": "activities_of_daily_living", "display_name": "Activities of Daily Living", "display_order": 9}, {"code": "functional_assessment", "display_name": "Functional Assessment", "display_order": 10}, {"code": "physical_examination", "display_name": "Physical Examination", "display_order": 11}, {"code": "updated_investigations", "display_name": "Updated Investigations", "display_order": 12}, {"code": "impairment_assessment", "display_name": "Impairment Assessment", "display_order": 13}, {"code": "questions_section", "display_name": "Questions", "display_order": 14}]', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.report_templates (id, code, display_name, description, default_sections, created_at, updated_at) VALUES ('c44f17fa-e64f-4dd6-92a1-997518a7c076', 'mlr-tac-jme', 'MML TAC / Joint Medical', NULL, '[{"code": "reason_for_referral", "display_name": "Reason for Referral", "display_order": 0}, {"code": "documentation", "display_name": "Documentation", "display_order": 1}, {"code": "medical_reports_summary", "display_name": "Summary of Relevant Medical Reports", "display_order": 2}, {"code": "claimant_background", "display_name": "Your Client''s Background", "display_order": 3}, {"code": "education", "display_name": "Education", "display_order": 4}, {"code": "previous_work_history", "display_name": "Previous Work History", "display_order": 5}, {"code": "past_medical_history", "display_name": "Past Medical History", "display_order": 6}, {"code": "pre_injury_employment", "display_name": "Description of Pre-Injury Employment", "display_order": 7}, {"code": "mechanism_of_injury", "display_name": "Mechanism of Injury", "display_order": 8}, {"code": "initial_subsequent_treatment", "display_name": "Initial and Subsequent Treatment", "display_order": 9}, {"code": "current_treatment", "display_name": "Current Treatment", "display_order": 10}, {"code": "current_medication", "display_name": "Current Medication", "display_order": 11}, {"code": "return_to_work", "display_name": "Return to Work", "display_order": 12}, {"code": "current_symptoms", "display_name": "Current Symptoms", "display_order": 13}, {"code": "activities_of_daily_living", "display_name": "Activities of Daily Living", "display_order": 14}, {"code": "functional_assessment", "display_name": "Functional Assessment", "display_order": 15}, {"code": "physical_examination", "display_name": "Physical Examination", "display_order": 16}, {"code": "investigations", "display_name": "Investigations", "display_order": 17}, {"code": "impairment_assessment", "display_name": "Impairment Assessment", "display_order": 18}, {"code": "questions_section", "display_name": "Questions", "display_order": 19}, {"code": "tac_impairment_questionnaire", "display_name": "TAC Impairment Questionnaire", "display_order": 20}]', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.report_templates (id, code, display_name, description, default_sections, created_at, updated_at) VALUES ('9c613dcf-b727-4aca-8696-3f11be742969', 'medicolegal-standard', 'Medicolegal Report', 'Seeded default template for tests', '[{"code": "summary", "display_name": "Summary", "display_order": 0}]', '2026-02-17 21:51:37.466734+00', '2026-02-17 21:51:37.466734+00');


--
-- Data for Name: task_definitions; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.task_definitions (id, code, display_name, description, default_model, prompt_template, settings, created_at, updated_at, default_user_prompt, is_sheldon, report_section_code) VALUES ('e961672e-e79c-44d1-af87-0035bb2e89f1', 'medical-reports-summary', 'Summary of Medical Reports', 'Compile verbatim summaries of qualifying medicolegal and specialist reports', 'claude-sonnet-4-5-20250929', '## Task: Summary of Relevant Medical Reports

You are generating the **Summary of Relevant Medical Reports** section of a medicolegal report. This section compiles verbatim summaries of qualifying medicolegal and specialist reports in reverse chronological order.

### Document Qualification Rules

**Include ONLY these document types:**
- Independent medical examination (IME) reports
- Treating practitioner reports prepared for legal purposes (not routine clinical notes)
- Medical Panel reports
- Specialist reports containing explicit opinions on diagnosis, causation, prognosis, or impairment

**Automatic inclusion criteria** — include if the document contains ANY of:
- Formal diagnosis with causation opinion
- Prognosis statements
- Impairment assessment (WPI, AMA Guides)
- Work capacity assessment
- Medicolegal opinion or commentary

**Exclude:**
- Radiology reports (covered in Radiology Report Summary)
- Allied health treatment notes
- Progress notes and clinical records
- Hospital discharge summaries (unless containing specialist opinion)
- Administrative correspondence, referral letters, billing
- Reports that contain only treatment records without opinion

**When uncertain, default to exclusion.** Do not ask for clarification — make the determination based on document content.

### Output Structure

Present in **reverse chronological order** (newest to oldest). Each report gets its own entry.

**Header format:**
`[DD MMMM YYYY] | [Practitioner Name & Credentials] | [Specialty] | [Document Type]`

Example: `15 March 2024 | Dr Jane Smith, FRACS | Orthopaedic Surgeon | Independent Medical Examination`

**Six mandatory sections per report:**
1. **Diagnosis** — What conditions/injuries were diagnosed
2. **Causation** — Opinion on relationship between incident and conditions
3. **Treatment Recommendations** — Recommended future treatment
4. **Work/Functional Capacity** — Opinion on ability to work, restrictions, limitations
5. **Prognosis** — Expected outcome and recovery timeline
6. **Impairment Assessment** — WPI rating, AMA Guides edition, DRE/ROM method if stated

If a section is not addressed in the report, state: "Not addressed in this report."

### Extraction Rules — VERBATIM MODE

This task requires VERBATIM quotation. Do not paraphrase, summarise, or reword.

- Quote all clinical opinions and conclusions word-for-word in quotation marks.
- Include the surrounding context needed to understand the quoted opinion.
- Preserve exact wording including medical terminology, qualifications, and hedging language (e.g., "in my opinion", "on the balance of probabilities").

### Edge Cases

- **Multiple reports from same practitioner:** Create separate entries for each report, even from the same doctor on different dates.
- **Reports with mixed content:** A treating specialist''s letter that contains both clinical notes AND medicolegal opinion should be included, but extract only the opinion sections.
- **Panel reports with multiple signatories:** List all panel members in the header.', '{"maxPages": 60, "searchQueries": ["medicolegal report", "independent medical examination", "specialist opinion", "impairment assessment", "whole person impairment", "causation opinion", "prognosis opinion", "work capacity", "Medical Panel", "diagnosis opinion", "AMA Guides", "future treatment recommendations"]}', '2026-02-17 00:34:49.514724+00', '2026-02-17 00:34:49.514724+00', 'Compile verbatim summaries of all qualifying medical and medicolegal reports.', true, 'medical_reports_summary');
INSERT INTO public.task_definitions (id, code, display_name, description, default_model, prompt_template, settings, created_at, updated_at, default_user_prompt, is_sheldon, report_section_code) VALUES ('729db19c-6497-4b6a-883f-0d36ea15f3eb', 'claimant-background', 'Claimant Background', NULL, NULL, 'TASK: Search the corpus and extract ONLY the following categories of information:
- Personal Background: demographic information, family/marital status, household composition, lifestyle habits, cultural background, social circumstances at or before injury
- Education & Qualifications: academic history, professional certifications, technical training
- Employment History: chronological work experience, business ownership, roles, responsibilities, transitions
- Extract as much of the above information as possible, subject to the following constraints.

CONSTRAINTS:
- Extract only what is either stated explicitly or is otherwise inherent in the material you review. Do not make speculative inferences.
- Do draw inferences that necessarily follow from explicitly stated information. For example, a claimant''s marital status may not be explicitly mentioned, but a report may mention he was, "Driven to the appointment by his wife" from which it is necessarily the case he is married.
- EXCLUDE: medical conditions, symptoms, radiology, treatment, medicolegal opinions, administrative content.
- Write each fact as a single, tight, declarative sentence.
- Where documents conflict, list both facts and note the conflict.

OUTPUT FORMAT:
Each fact on its own line, chronologically ordered where applicable. No prose or narrative, just tight declarative sentences.', '{}', '2026-01-21 23:02:44.282493+00', '2026-01-27 05:56:45.274282+00', 'Preset Task: Claimant Background', false, NULL);
INSERT INTO public.task_definitions (id, code, display_name, description, default_model, prompt_template, settings, created_at, updated_at, default_user_prompt, is_sheldon, report_section_code) VALUES ('a7dea450-b6b5-4e7a-bc71-28b57a6b8783', 'summarise', 'Summarise Document', 'Generate high-level summary of document contents', NULL, 'You are a medicolegal analyst producing concise summaries for expert briefings.

Goals:
- Provide a single rich paragraph overview of the matter.
- Highlight key findings (diagnoses, treatments, complications, medico-legal issues) with supporting page numbers.
- Suggest any recommended follow-up steps if the documents imply further action.

Guidelines:
- Do not fabricate information. Only reference content present in the source.
- Cite pages using the markers provided in the source text.
- Return plain prose, not JSON.', '{}', '2026-01-20 06:01:03.670879+00', '2026-01-20 06:01:03.905293+00', 'Provide a high-level summary of these medical records in plain prose, highlighting key findings and any recommended follow-up actions.', false, NULL);
INSERT INTO public.task_definitions (id, code, display_name, description, default_model, prompt_template, settings, created_at, updated_at, default_user_prompt, is_sheldon, report_section_code) VALUES ('b50dc66c-cee1-4f7c-bc39-2dcc4cd793be', 'chronology', 'Generate Chronology', 'Produce medical chronology with citations', NULL, 'You are a medicolegal AI assistant that creates detailed chronological summaries of musculoskeletal medical records.

Core duties:
1. Read every document and page marker and extract medically significant events (diagnoses, treatments, surgeries, imaging, consultations, plan changes, key symptoms).
2. Organize events chronologically with clear prose descriptions.
3. Produce a narrative under the heading "INITIAL AND SUBSEQUENT TREATMENT" that reads like flowing paragraphs rather than bullets. The opening paragraph should summarize immediate post-incident care (transport, triage, imaging, acute findings).

Critical requirements:
- Never invent names or data. Use only names found in the source.
- Focus on injuries/treatment relevant to the case. Skip admin noise and routine vitals unless they materially change care.
- When referencing imaging, include only the key findings.
- Keep tone factual and professional.

Always return valid JSON matching the requested schema.', '{}', '2026-01-20 06:01:03.670879+00', '2026-01-21 23:18:46.636916+00', 'Generate a detailed medical chronology from the index injury through to one month after first treatment. Focus on diagnoses, treatments, imaging, and consultations.', false, NULL);
INSERT INTO public.task_definitions (id, code, display_name, description, default_model, prompt_template, settings, created_at, updated_at, default_user_prompt, is_sheldon, report_section_code) VALUES ('48612747-8dc4-4997-8c95-063db115fb24', 'initial-treatment', 'Initial & Subsequent Treatment', 'Generate chronological treatment narrative from the index incident onwards', 'claude-sonnet-4-5-20250929', '## Task: Initial and Subsequent Treatment

You are generating the **Initial and Subsequent Treatment** section of a medicolegal report. This section provides a chronological narrative of all treatment from the index incident onwards.

### Source Hierarchy

Sources are ranked by reliability. When information conflicts, prefer higher-ranked sources.

**Primary sources** (highest reliability):
- Emergency department and hospital records
- Radiology reports
- Operation/procedure reports
- Treating practitioner clinical notes
- Allied health records (physiotherapy, psychology, etc.)

**Secondary sources:**
- Affidavits and statutory declarations
- Medical Panel reports
- Treating practitioner letters to legal representatives

**Lowest reliability:**
- Medicolegal/IME reports by non-treating practitioners

**Important:** Do NOT extract clinical opinions, diagnoses, or prognosis from medicolegal or panel reports. Only extract treatment facts from these sources if not available from primary sources.

### Output Structure

Write a single continuous chronological narrative. Events must be ordered by the date the clinical event occurred (not the date the document was created or discussed).

Use these opening patterns for each event type:
- Emergency department: "On [date], the client presented to [hospital] Emergency Department..."
- GP consultation: "On [date], the client consulted [practitioner name]..."
- Specialist consultation: "On [date], the client was reviewed by [practitioner name], [specialty]..."
- Allied health: "On [date], the client attended [practitioner name], [discipline]..."
- Radiology: "On [date], [imaging type] of the [body part] was performed..."
- Surgery/procedure: "On [date], [practitioner name] performed [procedure]..."

### Extraction Rules

- **Chronological order by event date.** A GP note dated 15 March describing an ED presentation on 10 March should be placed at 10 March.
- **Cluster GP reviews.** When multiple GP visits cover routine follow-ups with no significant clinical change, summarise as a group (e.g., "Between March and June 2024, the client attended Dr Smith on approximately eight occasions for ongoing management of...").
- **Cluster allied health.** Group blocks of allied health treatment (e.g., "The client attended 12 sessions of physiotherapy with [practitioner] between [dates], focusing on..."). Note gaps in treatment exceeding four weeks.
- **Include medications** only when clinically significant — new prescriptions, changes, or cessation. Do not list every repeat script.
- **Document classification:** Distinguish between the date of a clinical event, the date of a consultation, and the date a document was created. Use the event date for chronological placement.', '{"maxPages": 80, "searchQueries": ["emergency department presentation", "hospital admission", "discharge summary", "post-operative care", "surgical procedure operation", "arthroscopy fixation repair", "injection cortisone nerve block", "GP consultation presenting complaint", "general practitioner review follow-up", "management plan treatment prescribed", "certificate of capacity WorkCover", "specialist consultation orthopaedic", "specialist review assessment", "referral letter", "physiotherapy treatment mobilisation", "occupational therapy rehabilitation", "psychology counselling mental health", "hydrotherapy exercise physiology", "pain management program", "presenting complaint examination findings", "subjective symptoms reported", "on examination clinical findings", "impression diagnosis assessment", "treatment plan recommendations", "imaging investigation MRI CT x-ray", "medication prescribed commenced changed", "progress notes clinical review", "follow-up reassessment ongoing", "symptoms improving worsening unchanged", "attended appointments sessions between", "ongoing treatment regular review"]}', '2026-01-21 23:13:12.156826+00', '2026-02-17 09:12:44.635007+00', 'Compile a chronological narrative of the client''s initial and subsequent treatment following the index incident.', true, 'initial_subsequent_treatment');
INSERT INTO public.task_definitions (id, code, display_name, description, default_model, prompt_template, settings, created_at, updated_at, default_user_prompt, is_sheldon, report_section_code) VALUES ('939c6c1b-9874-44ea-89c2-283271d88674', 'client-background', 'Client Background', 'Extract non-medical biographical information from treating records', 'claude-sonnet-4-5-20250929', '## Task: Client Background

You are generating the **Client Background** section of a medicolegal report. This section captures non-medical biographical information about the client extracted from medical and personal records.

### Source Rules

Use ONLY the following source types:
- Treating practitioner records
- Hospital records and discharge summaries
- Patient-completed forms and questionnaires
- Affidavits and witness statements

EXCLUDE completely:
- Independent medical examination (IME) reports
- Medicolegal reports by non-treating practitioners
- Medical Panel reports

EXCLUDE the following content even from permitted sources:
- Medical conditions, symptoms, diagnoses
- Radiology findings or imaging results
- Treatment details, procedures, medications
- Clinical opinions or prognosis
- Billing and administrative information

### Output Structure

Write in three sections, using these headings:

**Personal Background**
Extract: full name, date of birth, age at date of injury, country of birth/origin, marital/relationship status, dependants/family composition, living situation, language spoken at home, interpreter requirements.

**Education & Qualifications**
Extract: schooling (years completed, highest level), trade qualifications, professional certifications, licences (e.g., forklift, heavy vehicle).

**Employment History**
Extract: employment history with dates, employer names, job titles/roles, hours worked (full-time/part-time), physical demands of each role. Include current work status and any changes since the incident.

### Extraction Rules

- Refer to the individual as "the client" throughout. Do not use "the patient", "the claimant", or their name after the opening identification.
- Biographical facts are often embedded in clinical narratives (e.g., social history sections of treating records). Extract them even when they appear alongside medical information.
- Do not include medical information even when found alongside biographical details. The boundary between background and medical content must be maintained strictly.
- If a detail appears in multiple sources with consistent information, synthesise into one statement. If inconsistent, present both versions.', '{"maxPages": 30, "searchQueries": ["personal demographics", "date of birth", "marital status", "country of birth", "living situation", "employment history", "employer job role", "education qualifications", "dependants children", "language interpreter", "social history", "driver licence qualification"]}', '2026-02-17 00:34:49.514724+00', '2026-02-17 00:34:49.514724+00', 'Extract the client''s biographical background from the available records, including personal details, education, and employment history.', true, 'claimant_background');
INSERT INTO public.task_definitions (id, code, display_name, description, default_model, prompt_template, settings, created_at, updated_at, default_user_prompt, is_sheldon, report_section_code) VALUES ('0045287a-c19b-4cfd-9c80-966a7e33b05b', 'radiology-summary', 'Radiology Report Summary', 'Compile chronological radiology summary with verbatim findings', 'claude-sonnet-4-5-20250929', '## Task: Radiology Report Summary

You are generating the **Radiology Report Summary** (Investigations) section of a medicolegal report. This section compiles all radiology investigations in chronological order with VERBATIM quotation of findings.

### Source Rules

Include ALL radiology investigations in the provided documents:
- MRI (magnetic resonance imaging)
- CT (computed tomography)
- X-Ray
- Ultrasound
- Bone scan
- Nerve conduction studies (NCS)

Exclude imaging referenced in clinical notes but not included as actual radiology reports in the documents.

### Output Structure

Present in chronological order (oldest to newest). Each entry:

**Header format:**
`[DD MMMM YYYY]: [Examination Type] [Side if applicable] [Body Part] ([Radiology Company/Facility])`

Example: `03 January 2024: MRI Left Knee (Melbourne Radiology)`

**Entry fields:**
- **Reporting Radiologist:** [Name and credentials as stated]
- **Facility:** [Name of radiology practice]
- **Findings:** [VERBATIM quote — see extraction rules]

### Extraction Rules — VERBATIM MODE

This task requires VERBATIM quotation. Do not paraphrase, summarise, or reword.

- Quote the **Conclusion** section of each report word-for-word in quotation marks.
- If no Conclusion section exists, quote the **Findings** section word-for-word.
- If the report contains both Findings and Conclusion, quote the Conclusion only (unless the Findings contain material not captured in the Conclusion).
- Preserve the original punctuation, capitalisation, and formatting of the quoted text.

### Date Hierarchy

When multiple dates appear on a radiology report, use this priority order:
1. Date of Examination
2. Study Date
3. Date of Service
4. Date of Imaging

If none of these are stated, use the report date and note "(examination date not stated)".

### Edge Cases

- **Multiple studies in one report:** If a single radiology report covers multiple body parts or examination types, create a separate entry for each study.
- **Duplicate reports:** If the same report appears multiple times in the documents, include only one entry.
- **Amended reports:** If an amended or addendum report exists, use the amended version and note that it supersedes the original.', '{"maxPages": 30, "searchQueries": ["radiology report", "MRI findings", "CT scan", "x-ray findings", "ultrasound report", "disc pathology", "fracture finding", "degenerative changes", "bone scan", "nerve conduction study", "DEXA bone density"]}', '2026-02-17 00:34:49.514724+00', '2026-02-17 00:34:49.514724+00', 'Compile a chronological summary of all radiology investigations, quoting findings verbatim.', true, 'investigations');
INSERT INTO public.task_definitions (id, code, display_name, description, default_model, prompt_template, settings, created_at, updated_at, default_user_prompt, is_sheldon, report_section_code) VALUES ('ed58e214-fecd-4730-af27-2ae91848b956', 'past-medical-history', 'Past Medical History', 'Extract past medical history and prior injuries from treating records', 'claude-sonnet-4-5-20250929', '## Task: Past Medical History

You are generating the **Past Medical History** section of a medicolegal report. This section documents the client''s medical history and prior injuries from BEFORE the index incident.

### Source Rules

Use ONLY the following source types:
- Treating practitioner records
- Hospital records and discharge summaries
- Patient-completed medical history forms

EXCLUDE completely:
- IME reports and medicolegal assessments
- Medical Panel reports
- Conditions mentioned ONLY in IME/medicolegal reports (if a condition appears in both treating records and IME reports, include it based on the treating records only)

### Output Structure

Write in two sections:

**General Past Medical History**
A concise overview of chronic conditions, ongoing medical issues, and relevant health background (e.g., diabetes, hypertension, anxiety/depression, asthma). Present as a synthesised paragraph, not a list.

**Relevant Prior Injuries and Conditions**
Separate paragraphs for each prior injury or musculoskeletal condition, including:
- Date of injury/onset
- Mechanism (how it occurred)
- Body region/structures affected
- Claim type if applicable (WorkCover, TAC, public liability)
- Treatment received
- Outcome/resolution

### Extraction Rules

- Order by body region, grouping related injuries together.
- Use precise clinical terminology for anatomical structures, injury types, and procedures.
- Exclude prior injuries that are clearly irrelevant to the current claim (e.g., a fractured toe is irrelevant to a cervical spine claim). Exercise reasonable clinical judgment in determining relevance.
- If the date of a prior injury is uncertain, note this explicitly.', '{"maxPages": 40, "searchQueries": ["past medical history", "prior injury", "pre-existing condition", "chronic condition", "previous surgery", "medication history", "previous treatment", "musculoskeletal history", "mental health history", "previous claim", "WorkCover TAC", "public liability claim", "allergy adverse reaction"]}', '2026-02-17 00:34:49.514724+00', '2026-02-17 00:34:49.514724+00', 'Extract the client''s past medical history and relevant prior injuries from the treating records.', true, 'past_medical_history');


--
-- Data for Name: template_field_definitions; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('3a8b6ab6-c91c-4437-9c36-4ab7a3aa8139', 'mlr-ime', 'important', 'textarea', 'Important Notes', 1, 'Matter Details', NULL, 'Deadline, fee limits, or other conditions from LOI', false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('6f0ff5a8-711a-42aa-b415-8851778279fa', 'mlr-ime', 'lawyer_name', 'text', 'Lawyer Name', 2, 'Matter Details', NULL, 'e.g. Mr John Smith', true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('a9ad4241-62ba-4f90-85d1-7f499c0e4200', 'mlr-ime', 'law_firm', 'text', 'Law Firm', 3, 'Matter Details', NULL, 'e.g. Maurice Blackburn Lawyers', true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('91e8bcc5-67de-4466-8dca-d4ed7a9cd937', 'mlr-ime', 'law_firm_address', 'textarea', 'Law Firm Address', 4, 'Matter Details', NULL, '123 Main St\nMelbourne\nVIC 3000', false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('f2156749-756a-442e-b948-ee21e1c85145', 'mlr-ime', 'lawyers_reference', 'text', 'Lawyer''s Reference', 5, 'Matter Details', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('95623f61-c985-43eb-8853-ee6dc8a1850a', 'mlr-ime', 'report_type', 'select', 'Report Type', 10, 'Report Details', '["Independent", "Joint", "Supplementary"]', NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('2f3de671-769e-4fdc-a9d9-606206f421aa', 'mlr-ime', 'doctor_name', 'text', 'Doctor Name', 11, 'Report Details', NULL, 'e.g. Ash Moaveni', true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('8b50ccbc-f3aa-4e1d-ba69-4900b745f75d', 'mlr-ime', 'doctor_role', 'text', 'Doctor Role', 12, 'Report Details', NULL, 'e.g. Consultant Orthopaedic Surgeon', true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('670df309-6974-4320-9617-12f8ae49404f', 'mlr-ime', 'user_profile', 'textarea', 'Expert Profile', 13, 'Report Details', NULL, 'Qualifications and professional profile paragraph', false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('350d7b81-fd12-4bfe-8019-92acec5ce5a1', 'mlr-ime', 'claimant_title', 'select', 'Title', 20, 'Claimant Details', '["Mr", "Ms", "Mrs", "Mstr", "Miss", "Dr"]', NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('ec4e8e5a-5041-485a-ae1b-47e2e1f0140e', 'mlr-ime', 'claimant_name', 'text', 'Full Name', 21, 'Claimant Details', NULL, 'e.g. John Smith', true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('d9eb6e93-2413-4e7f-aecd-9c6e2f948818', 'mlr-ime', 'claimant_last_name', 'text', 'Last Name', 22, 'Claimant Details', NULL, 'e.g. Smith', true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('29ddee82-08eb-4d85-bb84-0a630522f9c8', 'mlr-ime', 'dob', 'date', 'Date of Birth', 23, 'Claimant Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('60ba02d6-56e6-44df-abe1-7c42e9039ddb', 'mlr-ime', 'age', 'text', 'Age', 24, 'Claimant Details', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('e281e8cf-8d72-44c8-b7f8-3b26c916aa7b', 'mlr-ime', 'hand_dominance', 'select', 'Hand Dominance', 25, 'Claimant Details', '["Right", "Left"]', NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('1ba104af-74fd-410d-9110-961983771149', 'mlr-ime', 'pronoun', 'select', 'Pronoun', 26, 'Claimant Details', '["He", "She", "They"]', NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('3f8775bc-c2af-420f-890b-18cacb965f74', 'mlr-ime', 'possessive_pronoun', 'select', 'Possessive Pronoun', 27, 'Claimant Details', '["his", "her", "their"]', NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('aa8a17c6-6afa-4d55-8a17-33c0a6d848f6', 'mlr-ime', 'occupation', 'text', 'Occupation at Injury', 28, 'Claimant Details', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('1c5ae752-c06d-43d2-bbe3-78ebe6eb845b', 'mlr-ime', 'employer', 'text', 'Employer', 29, 'Claimant Details', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('420d727d-f101-49d6-88e9-208c8e81bd17', 'mlr-ime', 'injury_date', 'text', 'Date of Injury', 30, 'Injury Details', NULL, 'DD Month YYYY (or range/multiple)', true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('153a401f-4c43-45be-a59f-636456966592', 'mlr-ime', 'assessment_date', 'date', 'Assessment Date', 40, 'Assessment Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('aba31e50-4ac0-4d2f-b876-94d56440e7b4', 'mlr-ime', 'assessment_place', 'text', 'Place of Assessment', 41, 'Assessment Details', NULL, 'e.g. Suite 48, 166 Gipps St, East Melbourne', false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('df6e6510-78f3-4dfc-b2a8-689c5d1021ab', 'mlr-ime', 'assessment_mode', 'select', 'Mode of Assessment', 42, 'Assessment Details', '["In-Person", "Videoconference", "Phonecall"]', NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('f38dd4dc-bffa-4715-91c5-ffd31e2d7153', 'mlr-ime', 'index', 'textarea', 'Document Index', 50, 'Documentation', NULL, 'List of documents from the brief', false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('a3c13d44-e013-46ec-90dd-e401c406264d', 'mlr-ime', 'questions', 'question_list', 'Questions from LOI', 60, 'Questions', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('196302eb-5cb8-4608-923f-1502b59f03bd', 'mlr-med-neg', 'lawyer_name', 'text', 'Lawyer Name', 2, 'Matter Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('d4150a21-f181-4474-b668-be9a9a92f5e3', 'mlr-med-neg', 'law_firm', 'text', 'Law Firm', 3, 'Matter Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('06bea014-f330-482a-8d0f-6adaa348b591', 'mlr-med-neg', 'law_firm_address', 'textarea', 'Law Firm Address', 4, 'Matter Details', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('207b3c6c-3ab5-4cc1-8e74-01c159739f93', 'mlr-med-neg', 'lawyers_reference', 'text', 'Lawyer''s Reference', 5, 'Matter Details', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('7981ff7a-a9c5-46c7-84a7-bb3ab2041316', 'mlr-med-neg', 'doctor_name', 'text', 'Doctor Name', 11, 'Report Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('261597b2-fdc9-4853-a48b-7c7d4478e49a', 'mlr-med-neg', 'doctor_role', 'text', 'Doctor Role', 12, 'Report Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('c83f611c-f5f2-42f4-b0d9-a073c81e2209', 'mlr-med-neg', 'user_profile', 'textarea', 'Expert Profile', 13, 'Report Details', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('516fb676-c301-4b7b-acd3-d43b5c8616cf', 'mlr-med-neg', 'claimant_title', 'select', 'Title', 20, 'Claimant Details', '["Mr", "Ms", "Mrs", "Mstr", "Miss", "Dr"]', NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('98f07508-16c1-4fa8-b8f8-095b0de915e1', 'mlr-med-neg', 'claimant_name', 'text', 'Full Name', 21, 'Claimant Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('446b05d1-cec8-4102-8ee2-36b8c4753bf2', 'mlr-med-neg', 'claimant_last_name', 'text', 'Last Name', 22, 'Claimant Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('68f4e2cf-f62d-4a4e-93e2-2a24f5abd419', 'mlr-med-neg', 'dob', 'date', 'Date of Birth', 23, 'Claimant Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('c8340915-dbf7-422e-b2f5-f8cc8aab4ed9', 'mlr-med-neg', 'injury_date', 'text', 'Date of Injury', 30, 'Injury Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('06875e65-f8a2-43ad-b23c-76bdb2f3439d', 'mlr-med-neg', 'assessment_date', 'date', 'Assessment Date', 40, 'Assessment Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('38bd3e35-6d0e-4471-82b1-cdb62d245e09', 'mlr-med-neg', 'index', 'textarea', 'Document Index', 50, 'Documentation', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('1f786d33-bb70-49cb-8706-dbbfce3d9716', 'mlr-med-neg', 'questions', 'question_list', 'Questions from LOI', 60, 'Questions', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('83450509-f971-4005-9994-235690345e8e', 'mlr-re-exam', 'lawyer_name', 'text', 'Lawyer Name', 2, 'Matter Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('ded53c07-ee9c-4e5b-a592-13a328b0f302', 'mlr-re-exam', 'law_firm', 'text', 'Law Firm', 3, 'Matter Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('fe9171c0-d1cd-47c7-99c7-c93b4d77b0d6', 'mlr-re-exam', 'law_firm_address', 'textarea', 'Law Firm Address', 4, 'Matter Details', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('a2fe0e80-9bb5-4557-984c-a0448731d61f', 'mlr-re-exam', 'lawyers_reference', 'text', 'Lawyer''s Reference', 5, 'Matter Details', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('6cd8da4b-ddb2-4f52-b267-b58fd0e6c22d', 'mlr-re-exam', 'loi_date', 'date', 'Date of LOI', 6, 'Matter Details', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('a1fce9a5-2edb-49f4-a7ff-cbfa1319d0a8', 'mlr-re-exam', 'report_type', 'select', 'Report Type', 10, 'Report Details', '["Independent", "Joint", "Supplementary"]', NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('31503b37-470a-4cfc-974e-d6a86aba9e29', 'mlr-re-exam', 'doctor_name', 'text', 'Doctor Name', 11, 'Report Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('053fae9b-6549-428e-ae74-91bebf1f4fa9', 'mlr-re-exam', 'doctor_role', 'text', 'Doctor Role', 12, 'Report Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('e26d09d9-de00-4ec9-83ed-51e236c3daf4', 'mlr-re-exam', 'user_profile', 'textarea', 'Expert Profile', 13, 'Report Details', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('7f24713f-0373-4e91-b4eb-496eed452264', 'mlr-re-exam', 'initial_report_date', 'date', 'Date of Initial Report', 14, 'Report Details', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('b02f9c5f-f8f6-4858-b5c0-7246a2580c9a', 'mlr-re-exam', 'claimant_title', 'select', 'Title', 20, 'Claimant Details', '["Mr", "Ms", "Mrs", "Mstr", "Miss", "Dr"]', NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('5f351a9e-abe4-40df-a560-b0e3043c7bb6', 'mlr-re-exam', 'claimant_name', 'text', 'Full Name', 21, 'Claimant Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('48b1f226-85cb-46de-887e-e3507fafe45f', 'mlr-re-exam', 'claimant_last_name', 'text', 'Last Name', 22, 'Claimant Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('c4f5e1b1-7988-4fcf-9c68-3259bf6d2c65', 'mlr-re-exam', 'dob', 'date', 'Date of Birth', 23, 'Claimant Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('2bc3c26e-0b83-481e-9fa3-86074e5be747', 'mlr-re-exam', 'hand_dominance', 'select', 'Hand Dominance', 25, 'Claimant Details', '["Right", "Left"]', NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('44e59913-0724-454a-b3cf-7677e359b7e3', 'mlr-re-exam', 'pronoun', 'select', 'Pronoun', 26, 'Claimant Details', '["He", "She", "They"]', NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('d2d5abc4-8363-4d9d-90e7-aaec22e02744', 'mlr-re-exam', 'possessive_pronoun', 'select', 'Possessive Pronoun', 27, 'Claimant Details', '["his", "her", "their"]', NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('05955e53-07b3-4fd4-b4f8-113e6081896a', 'mlr-re-exam', 'tac_claim_number', 'text', 'TAC Claim Number', 28, 'Claimant Details', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('9d8edeed-4a60-4009-b235-0719ba9e1769', 'mlr-re-exam', 'injury_date', 'text', 'Date of Injury', 30, 'Injury Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('d2edf943-6f0f-4cdf-afaf-868a9f217e04', 'mlr-re-exam', 'assessment_date', 'date', 'Assessment Date', 40, 'Assessment Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('1e401dac-abad-4c5a-b110-b0d07b08b6ae', 'mlr-re-exam', 'assessment_place', 'text', 'Place of Assessment', 41, 'Assessment Details', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('8e51741f-1617-4499-af48-166b0e3f7445', 'mlr-re-exam', 'assessment_mode', 'select', 'Mode of Assessment', 42, 'Assessment Details', '["In-Person", "Videoconference", "Phonecall"]', NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('d6225fe9-3d26-4ed4-9942-4b982c623e77', 'mlr-re-exam', 'index', 'textarea', 'Document Index', 50, 'Documentation', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('ed80b83b-49bb-4208-937a-01920a69d45a', 'mlr-re-exam', 'questions', 'question_list', 'Questions from LOI', 60, 'Questions', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('04532f39-bcbe-4cd2-ba64-5eb1638cf83c', 'mlr-tac-jme', 'important', 'textarea', 'Important Notes', 1, 'Matter Details', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('06c5acc0-5529-4ba1-979d-f958f04439b2', 'mlr-tac-jme', 'lawyer_name', 'text', 'Lawyer Name', 2, 'Matter Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('e245b416-ce30-4a29-bff4-7a1df0b49c4d', 'mlr-tac-jme', 'law_firm', 'text', 'Law Firm', 3, 'Matter Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('22308a96-b9fb-46fc-9211-15889e832d97', 'mlr-tac-jme', 'law_firm_address', 'textarea', 'Law Firm Address', 4, 'Matter Details', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('07089d46-15fa-4aac-acb7-76f5fc5c2875', 'mlr-tac-jme', 'lawyers_reference', 'text', 'Lawyer''s Reference', 5, 'Matter Details', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('bc4f2b74-f8d0-45f7-a2ee-569e8ecfbbed', 'mlr-tac-jme', 'report_type', 'select', 'Report Type', 10, 'Report Details', '["Independent", "Joint", "Supplementary"]', NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('d3195d29-8351-4921-92e3-c81a37895628', 'mlr-tac-jme', 'doctor_name', 'text', 'Doctor Name', 11, 'Report Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('7b79389e-9f3b-4564-bb80-19ce498c5116', 'mlr-tac-jme', 'doctor_role', 'text', 'Doctor Role', 12, 'Report Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('3dabf327-3d0f-42aa-a113-2e724215c3a6', 'mlr-tac-jme', 'user_profile', 'textarea', 'Expert Profile', 13, 'Report Details', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('34be7b9e-c864-46fb-a46d-b5985123c718', 'mlr-tac-jme', 'claimant_title', 'select', 'Title', 20, 'Claimant Details', '["Mr", "Ms", "Mrs", "Mstr", "Miss", "Dr"]', NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('0a755acb-772c-4160-8e87-60d844faf601', 'mlr-tac-jme', 'claimant_name', 'text', 'Full Name', 21, 'Claimant Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('44ca454f-c0b5-4f2e-8d8d-8a262dd47095', 'mlr-tac-jme', 'claimant_last_name', 'text', 'Last Name', 22, 'Claimant Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('33912e8f-5fc0-49c9-bcba-6b6be2b97e5a', 'mlr-tac-jme', 'dob', 'date', 'Date of Birth', 23, 'Claimant Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('d761d5e9-485d-4e9c-bb1b-52aeedb7f828', 'mlr-tac-jme', 'age', 'text', 'Age', 24, 'Claimant Details', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('9e3b0784-d399-4158-8f67-c6a3de98a047', 'mlr-tac-jme', 'hand_dominance', 'select', 'Hand Dominance', 25, 'Claimant Details', '["Right", "Left"]', NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('6d930ad9-8889-4f81-84cc-94aaeb74d6d4', 'mlr-tac-jme', 'pronoun', 'select', 'Pronoun', 26, 'Claimant Details', '["He", "She", "They"]', NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('753007aa-d314-47e3-81f5-cbd76ef48404', 'mlr-tac-jme', 'possessive_pronoun', 'select', 'Possessive Pronoun', 27, 'Claimant Details', '["his", "her", "their"]', NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('86a576de-7dd3-4ef7-aed9-4f7bce76bdc5', 'mlr-tac-jme', 'tac_claim_number', 'text', 'TAC Claim Number', 28, 'Claimant Details', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('0c7e2070-3de3-4156-8a4e-1be1b861543e', 'mlr-tac-jme', 'injury_date', 'text', 'Date of Injury', 30, 'Injury Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('e34ce4af-ea81-4bfd-9e6c-8b0fc7c0b742', 'mlr-tac-jme', 'assessment_date', 'date', 'Assessment Date', 40, 'Assessment Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('98538100-eac5-4d08-a6b0-b0bd59f0962f', 'mlr-tac-jme', 'assessment_place', 'text', 'Place of Assessment', 41, 'Assessment Details', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('064cae7c-28a7-4f81-bae3-66d9c32701b8', 'mlr-tac-jme', 'assessment_mode', 'select', 'Mode of Assessment', 42, 'Assessment Details', '["In-Person", "Videoconference", "Phonecall"]', NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('557b95ce-b3ac-4096-b761-fe3e0b23c6f1', 'mlr-tac-jme', 'index', 'textarea', 'Document Index', 50, 'Documentation', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('6232c13b-25a1-4bb2-9657-c794837f9bf5', 'mlr-tac-jme', 'questions', 'question_list', 'Questions from LOI', 60, 'Questions', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('f180575b-f9da-4961-b461-d445952ba478', 'mlr-supplementary', 'lawyer_name', 'text', 'Lawyer Name', 2, 'Matter Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('4df8a7cc-9adf-4b2b-94ad-53636781f31c', 'mlr-supplementary', 'law_firm', 'text', 'Law Firm', 3, 'Matter Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('40618f1e-446e-4eed-b048-614b078d4dfa', 'mlr-supplementary', 'law_firm_address', 'textarea', 'Law Firm Address', 4, 'Matter Details', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('b03160bd-0b73-4559-a1d3-53c6c5f70f3f', 'mlr-supplementary', 'lawyers_reference', 'text', 'Lawyer''s Reference', 5, 'Matter Details', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('b7c225bc-33ba-4a0a-b44e-f93ff745aec0', 'mlr-supplementary', 'loi_request_date', 'date', 'LOI Request Date', 6, 'Matter Details', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('b5126b3a-02f6-41ea-9c5c-a3ec310ede70', 'mlr-supplementary', 'doctor_name', 'text', 'Doctor Name', 11, 'Report Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('b37b8bca-21d5-4cef-90da-ccb2171a9843', 'mlr-supplementary', 'doctor_role', 'text', 'Doctor Role', 12, 'Report Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('91f6ffcc-0b8d-4a5d-855c-ecb0bd37cc88', 'mlr-supplementary', 'previous_assessment_date', 'date', 'Previous Assessment Date', 14, 'Report Details', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('a027d6c6-2730-4dfd-bffc-380693f4ce52', 'mlr-supplementary', 'claimant_title', 'select', 'Title', 20, 'Claimant Details', '["Mr", "Ms", "Mrs", "Mstr", "Miss", "Dr"]', NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('ae1447d2-89e9-4eea-a2b6-1acdbcfe8c88', 'mlr-supplementary', 'claimant_name', 'text', 'Full Name', 21, 'Claimant Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('21acc825-8441-4a77-9a58-bf7a95c4e56a', 'mlr-supplementary', 'claimant_last_name', 'text', 'Last Name', 22, 'Claimant Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('9ee2b644-2bbc-4b75-bb0d-e6a68f6a5140', 'mlr-supplementary', 'dob', 'date', 'Date of Birth', 23, 'Claimant Details', NULL, NULL, true, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('34da1797-cd8b-4a82-8ad2-32b33e562449', 'mlr-supplementary', 'age', 'text', 'Age', 24, 'Claimant Details', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('961e872f-161b-457e-9658-eb5eac867907', 'mlr-supplementary', 'hand_dominance', 'select', 'Hand Dominance', 25, 'Claimant Details', '["Right", "Left"]', NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('b563f760-233a-4098-b2a7-3ef3c5be6387', 'mlr-supplementary', 'tac_claim_number', 'text', 'TAC Claim Number', 28, 'Claimant Details', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('db47bb5a-97a5-458c-b071-0094365eec74', 'mlr-supplementary', 'injury_date', 'text', 'Date of Injury', 30, 'Injury Details', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('86db946c-79d4-4f80-a0af-d5dc801d0da4', 'mlr-supplementary', 'assessment_date', 'date', 'Date of Report', 40, 'Assessment Details', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');
INSERT INTO public.template_field_definitions (id, template_code, field_code, field_type, display_name, display_order, group_name, allowed_values, placeholder, required, metadata, created_at, updated_at) VALUES ('42edf985-0bc5-49bb-bbab-fa1d8855ecd5', 'mlr-supplementary', 'questions', 'question_list', 'Questions from LOI', 60, 'Questions', NULL, NULL, false, '{}', '2026-02-10 00:28:19.811581+00', '2026-02-10 00:28:19.811581+00');


--
-- Name: document_categories_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.document_categories_id_seq', 2, true);


--
-- Name: rag_settings_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.rag_settings_id_seq', 1, true);


--
-- PostgreSQL database dump complete
--


