-- 036_seed_claimant_background_queries.sql
-- Seed fact-queries for the claimant_background section

BEGIN;

-- 1. Full name and aliases
INSERT INTO fact_queries (section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance)
VALUES (
  'claimant_background',
  'full_name',
  1,
  'What is the claimant''s full name and any known aliases?',
  '{"semantic": ["claimant", "name", "plaintiff", "patient", "client", "referred", "known as", "also known as", "maiden name", "née"], "keyword": []}',
  '## Fact Extraction: Full Name and Aliases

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
- Use formal language suitable for medicolegal reports',
  'Each fact should be a complete sentence. Include full name with proper capitalisation.'
);

-- 2. Date of birth / age
INSERT INTO fact_queries (section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance)
VALUES (
  'claimant_background',
  'date_of_birth',
  2,
  'What is the claimant''s date of birth and current age?',
  '{"semantic": ["date of birth", "DOB", "born", "age", "years old", "birthday"], "keyword": []}',
  '## Fact Extraction: Date of Birth and Age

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
- Use formal language suitable for medicolegal reports',
  'Use Australian date format (DD/MM/YYYY). Note the document date when recording age.'
);

-- 3. Address / living situation
INSERT INTO fact_queries (section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance)
VALUES (
  'claimant_background',
  'address',
  3,
  'What is the claimant''s address and living situation?',
  '{"semantic": ["address", "residence", "lives at", "residing", "home", "house", "apartment", "unit", "accommodation", "suburb", "postcode"], "keyword": []}',
  '## Fact Extraction: Address and Living Situation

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
- Use formal language suitable for medicolegal reports',
  'Include full address where available. Note if address has changed during the claim period.'
);

-- 4. Marital status
INSERT INTO fact_queries (section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance)
VALUES (
  'claimant_background',
  'marital_status',
  4,
  'What is the claimant''s marital status?',
  '{"semantic": ["wife", "husband", "spouse", "married", "divorced", "de facto", "partner", "separated", "wedding", "single", "widowed", "relationship"], "keyword": []}',
  '## Fact Extraction: Marital Status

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
- Use formal language suitable for medicolegal reports',
  'Include spouse name and relationship duration where available.'
);

-- 5. Dependents / children
INSERT INTO fact_queries (section_code, query_code, display_order, question, search_terms, prompt_template, output_guidance)
VALUES (
  'claimant_background',
  'dependents',
  5,
  'Does the claimant have any dependents or children?',
  '{"semantic": ["children", "child", "son", "daughter", "dependent", "kids", "family", "parent", "custody", "care"], "keyword": []}',
  '## Fact Extraction: Dependents and Children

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
- Use formal language suitable for medicolegal reports',
  'Include number of children, their ages, and living arrangements where available.'
);

COMMIT;
