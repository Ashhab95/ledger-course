---
id: "23"
slug: "23-openapi-contract"
title: "Writing the OpenAPI contract"
phase: 4
minutes: 95
format: 3
concepts:
  - { name: "OpenAPI — Learn (what OpenAPI is, structure, references)", url: "https://learn.openapis.org/" }
  - { name: "OpenAPI Specification 3.0.3", url: "https://spec.openapis.org/oas/v3.0.3" }
  - { name: "openapi-generator — usage: validate", url: "https://openapi-generator.tech/docs/usage#validate" }
  - { name: "openapi-generator — installation (npm wrapper)", url: "https://openapi-generator.tech/docs/installation" }
  - { name: "Nx — project configuration", url: "https://nx.dev/docs/reference/project-configuration" }
files:
  - "libs/api-contract/openapi/ledger-api.yaml"
  - "libs/api-contract/project.json"
  - "openapitools.json"
prereqs: ["14", "17"]
figures: 7
deferred:
  - { what: "the Maven plugin that turns the contract into Java interfaces, and the third module it writes them into", where: "lesson 24" }
  - { what: "controllers that implement the generated interfaces, and which rules of the contract the server really enforces (the `pattern` on Money)", where: "lesson 25" }
  - { what: "the Nx target that generates the Angular client, with its inputs, outputs and cache", where: "lesson 26" }
  - { what: "code-first in Spring: a description generated from the running server, and Swagger UI", where: "lesson 27" }
  - { what: "describing login and the token in the contract (security schemes)", where: "lesson 29" }
---

Ledger can now do everything a small bank needs: open accounts, take deposits, move money between accounts without losing a cent when two transfers collide, and page through the history. It has two faces. The server answers HTTP, and since phase 3 the Angular app in the browser shows Alice her accounts and lets her deposit and transfer. Every time the two sides exchange a message, both of them have to agree on what it looks like, and so far that agreement lives in two places written by hand: a Java record on the server and a TypeScript interface in the browser. This lesson writes the agreement down once, in one file that both sides will be built from. It is the start of phase 4, and it is the lesson where Spring, Angular and the workspace that holds them meet.

```diagram
{
  "type": "map",
  "view": "workspace",
  "highlight": "spec",
  "builtThrough": "23",
  "figure": "23.1",
  "caption": "This lesson adds one folder to the workspace, `libs/api-contract`, which sits between the Angular app and the server.",
  "look": "Look at the two dashed arrows that leave the crimson box. They end at two boxes that do not exist yet, one on the browser side and one on the server side: everything in phase 4 is about those two arrows."
}
```

Figure 23.1 is the workspace map from lesson 07: the course's one folder, with the Angular app on the left and the Maven project for the server on the right. The crimson box is the contract. It does not run, and it is not part of the server or of the browser app. It is a description that the other boxes will be generated from, which is why it sits between them.

## The same Account, written twice

Start with something you wrote. In lesson 04 the server learned to answer `GET /api/accounts/1`, and since lesson 09 it answers from the database. This is the record it turns into JSON, as it stands today:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountResponse.java (excerpt)
public record AccountResponse(Long id, String ownerName, BigDecimal balance, Instant openedAt) { … }
```

In lesson 17 the Angular app learned to ask the same question, and it needed to know what would come back. So you wrote the same shape again, in TypeScript:

```ts apps/ledger-web/src/app/accounts/account.ts (excerpt)
export interface Account {
  id: number;
  ownerName: string;
  balance: string;
  openedAt: string;
}
```

These two files describe one thing: the JSON that crosses the network when Alice's browser asks for account 1. Here it is, captured from the running server at the start of this lesson:

```terminal
$ curl -s localhost:8080/api/accounts/1
{"id":1,"ownerName":"Alice","balance":"100.00","openedAt":"2026-01-05T09:00:00Z"}
```

The four field names in that line appear in both files, and they match because a person copied them. Nothing else connects the two. The Java compiler reads only the Java file. The TypeScript compiler reads only the TypeScript file. The JSON between them is plain text that no compiler ever sees.

Now imagine a teammate renames `balance` to `currentBalance` in the Java record, a reasonable change on its own. Follow what happens, one step at a time:

| Step | What happens | Does anything complain? |
|---|---|---|
| 1 | The record is renamed, and the code that builds it is updated to match | the Java compiler is satisfied |
| 2 | The server's tests run; the one from lesson 04 that reads this reply looks for `balance` | it fails, so the teammate updates it to the new name: the test is the server's own copy, and it follows the server |
| 3 | The server now sends `"currentBalance":"100.00"` | nothing checks the wire |
| 4 | The Angular app reads `account.balance`, as its interface says | the TypeScript compiler is satisfied: the interface still has `balance` |
| 5 | Alice opens her accounts page | her balance is blank |

Every check ended green, and the first one to notice is Alice. Lesson 17's Your turn "A renamed field" showed the same thing with `ownerName`: a card with a balance and no name. The two descriptions are copies, and copies drift.

```diagram
{
  "figure": "23.2",
  "type": "compare",
  "width": 500,
  "caption": "Written twice by hand, the two sides can disagree silently; generated from one contract, they cannot.",
  "look": "Look at the left side: the arrow between the two copies is dashed because nothing checks it. On the right that arrow is gone, replaced by two arrows out of one file.",
  "legend": [
    { "role": "frontend", "label": "frontend" },
    { "role": "backend", "label": "backend" },
    { "role": "build", "label": "the contract" },
    { "line": "dashed", "label": "unchecked, or generated" }
  ],
  "left": { "title": "Written twice by hand", "spec": { "type": "boxes", "nodes": [
    { "id": "ts", "label": "account.ts", "sub": "balance", "role": "frontend", "mono": true, "x": 10, "y": 10, "w": 150, "h": 44 },
    { "id": "java", "label": "AccountResponse", "sub": "currentBalance", "role": "backend", "mono": true, "x": 10, "y": 130, "w": 150, "h": 44 } ],
    "edges": [ { "from": "ts", "to": "java", "label": "must match", "style": "dashed", "dir": "both" } ] } },
  "right": { "title": "Generated from one contract", "spec": { "type": "boxes", "nodes": [
    { "id": "spec", "label": "the contract", "role": "build", "x": 55, "y": 10, "w": 130, "h": 40, "accent": true },
    { "id": "ts", "label": "frontend code", "role": "frontend", "x": 0, "y": 150, "w": 105, "h": 40 },
    { "id": "java", "label": "backend code", "role": "backend", "x": 135, "y": 150, "w": 105, "h": 40 } ],
    "edges": [
      { "from": "spec", "to": "ts", "label": "generates", "style": "dashed", "labelPos": 0.65 },
      { "from": "spec", "to": "java", "label": "generates", "style": "dashed", "labelPos": 0.65 } ] } },
  "verdict": "Change one file; both sides follow or fail to compile."
}
```

**But why not write a test that compares them?** You could, and teams do. But a test that compares two copies is a third copy of the same knowledge, and it only covers the fields someone remembered to list. The fix that scales is to stop having copies.

:::yourturn Who notices first?
Today, before anything is generated, a teammate renames the one field of the server's deposit body, lesson 11's record, from amount to `value`, and changes nothing else. (a) Does the server still compile? (b) What happens when Alice submits the deposit form? (c) Which of the existing tests would catch it?
---
(a) Not at first. The controller calls `request.amount()`, so it stops compiling; the teammate changes that call to `request.value()`, and then everything compiles.

(b) The form still sends an `amount`. Jackson finds no `value` in the body, so the record's field is left empty (null), and the not-null rule from lesson 11 turns the request into a 400 rejection slip. Alice sees a validation message under the form instead of a new balance.

(c) On the server, lesson 11's `DepositControllerTest` posts `{"amount":"25.00"}` and would now get a 400, so it fails, but only when someone runs it. On the browser side, none: the lesson-19 spec answers with a fake response and never talks to the server. The only checks that see both sides are ones that send a real request across the network.
:::

## The bank's printed slip form

Go back to the bank branch of lesson 00. Alice fills in a deposit slip at the counter and pushes it through the window; the clerk behind the glass reads it. Suppose the counter's slip pads were printed by one printer, from its own idea of a deposit slip, and the clerk's reading checklist was typed up separately from someone's memory of the same slip. Sooner or later the slip says "Sum" where the checklist looks for "Amount", and a deposit is refused at the window for a reason nobody at the counter can see.

A real bank does not work like that. It keeps **one master template** of each form. The slip pads at the counter and the checklist behind the glass are both printed from it, so the two cannot disagree about a field: if head office renames a field, it changes the template, and both are reprinted.

That master template is what this lesson writes. In software it is called the **contract**: one file that describes every request the server accepts and every reply it gives, field by field. Ledger's is `libs/api-contract/openapi/ledger-api.yaml`. In the next lessons it becomes the input of a print shop: lesson 24 prints the clerk's checklist from it (Java code for the server), and lesson 26 prints the counter's slip pads (TypeScript code for the Angular app).

The picture has one place where it does not fit, and it matters later. A printed form constrains what a customer can write: there is a box for the amount and nowhere else to write. The contract does not stop anyone from sending different JSON. It is an agreement both sides are built to, not a guard on the wire; the last sections of this lesson come back to that.

:::keyidea The contract describes what crosses the wire, never how the server does it
Every path, method, request body, reply and field type that the browser and the server must agree on is written once, in the contract, and both sides' code is generated from it. What the server does with a request (the bank's rules, the database) is not in it: the contract is the printed form, not the officer behind the window.
:::

## What OpenAPI is

A contract needs a language. If every team invented its own way of writing "this path, this body, this reply", no tool could read anyone else's. **OpenAPI** is the standard language for describing HTTP APIs, where an API (application programming interface) means exactly what Ledger's server offers: a set of requests that other programs can send it. In its own documentation's words, OpenAPI is "the most broadly adopted industry standard for describing new APIs", and "having your API formally described in a machine-readable format allows automated tools to process it".

That second sentence is the whole reason for using a standard. Because the description follows fixed rules, three kinds of tool can read it:

- **Generators** write code from it: Java for the server, TypeScript for the browser. This is the print shop of lessons 24 and 26.
- **Validators** check that the file obeys OpenAPI's rules. You run one at the end of this lesson.
- **Documentation viewers** draw it as a web page where you can read every request and try it. Lesson 27 adds one.

If you have used FastAPI in Python, you have already seen an OpenAPI description: FastAPI builds one from your Pydantic models and serves it at `/openapi.json`, and its `/docs` page is a viewer drawn from it. FastAPI writes the description *from* your code. Ledger is going to do the opposite, and the difference has a name.

### Contract-first and code-first

There are two ways to end up with one description shared by both sides.

**Code-first** writes the server first and derives the description from the server's code, the way FastAPI does. The description is always accurate about the server, but it is an output of one side; the other side still has to copy from it.

**Contract-first** writes the description first, by hand, and makes it the input of both sides. Neither side copies; both are generated.

| | Code-first | Contract-first |
|---|---|---|
| What people write | the server code | the contract file |
| The description is | produced by the server | read by two generators |
| A renamed field | breaks the browser when it runs | breaks the build, on both sides |
| Who can start work | the server team first | both sides at once, from the agreed file |

Ledger uses contract-first from now on. Ledger's situation is a common one in real projects: the server already exists, so the contract has to describe what the server already does, field for field. In lesson 25 the server's hand-written records are replaced by generated ones, and every controller test you wrote since lesson 04 runs again against them. A contract that says pageNumber where lesson 14's server sends number fails there. So the rule for today is: write the contract from the code and from real responses, never from memory.

Lesson 27 shows code-first in Spring as well, as a way of checking that the server still matches the contract.

## Where the contract sits, and how Spring, Angular and Nx meet at it

This is the picture to hold on to for the whole of phase 4. The contract is a file in the workspace, and each of the next three lessons connects one tool to it.

```diagram
{
  "figure": "23.3",
  "type": "boxes",
  "width": 520,
  "caption": "One file feeds two generators, one run by Maven and one by Nx, and each side of Ledger is built against what its generator wrote.",
  "look": "Look at the bottom arrow, the JSON between the server and the browser. Nothing in the picture checks it directly; it is right because both ends are printed from the crimson file at the top.",
  "legend": [
    { "role": "build", "label": "the contract and the tools" },
    { "role": "backend", "label": "server side (Java)" },
    { "role": "frontend", "label": "browser side (TypeScript)" },
    { "line": "dashed", "label": "generated code" }
  ],
  "nodes": [
    { "id": "yaml", "label": "ledger-api.yaml", "sub": "libs/api-contract · lesson 23", "role": "build", "mono": true, "accent": true, "x": 150, "y": 0, "w": 220, "h": 46 },
    { "id": "mvn", "label": "Maven plugin", "sub": "lesson 24", "role": "build", "x": 0, "y": 100, "w": 180, "h": 44 },
    { "id": "nx", "label": "Nx target: generate", "sub": "lesson 26", "role": "build", "x": 340, "y": 100, "w": 180, "h": 44 },
    { "id": "java", "label": "ledger-contract", "sub": "Java interfaces and classes", "role": "backend", "mono": true, "x": 0, "y": 200, "w": 180, "h": 44 },
    { "id": "ts", "label": "libs/api-client", "sub": "TypeScript client", "role": "frontend", "mono": true, "x": 340, "y": 200, "w": 180, "h": 44 },
    { "id": "app", "label": "ledger-app", "sub": "controllers · lesson 25", "role": "backend", "mono": true, "x": 0, "y": 300, "w": 180, "h": 44 },
    { "id": "web", "label": "apps/ledger-web", "sub": "the Angular app", "role": "frontend", "mono": true, "x": 340, "y": 300, "w": 180, "h": 44 }
  ],
  "edges": [
    { "from": "yaml", "to": "mvn", "label": "read by", "via": [ { "x": 200, "y": 72 }, { "x": 90, "y": 72 } ] },
    { "from": "yaml", "to": "nx", "label": "read by", "via": [ { "x": 320, "y": 72 }, { "x": 430, "y": 72 } ] },
    { "from": "mvn", "to": "java", "label": "writes", "style": "dashed" },
    { "from": "nx", "to": "ts", "label": "writes", "style": "dashed" },
    { "from": "app", "to": "java", "label": "implements", "style": "muted" },
    { "from": "web", "to": "ts", "label": "imports", "style": "muted" },
    { "from": "app", "to": "web", "label": "JSON", "dir": "both" }
  ]
}
```

Read Figure 23.3 as a table of who does what, one lesson per row:

| Lesson | What is added | Where it lives | Which tool does it |
|---|---|---|---|
| 23 (this one) | the contract, and a check that it is well formed | `libs/api-contract` | you write it; Nx runs the check |
| 24 | Java interfaces and classes, generated on every server build | `apps/ledger-api/ledger-contract`, a new Maven module | Maven, through a plugin |
| 25 | the controllers implement those interfaces; the hand-written records go | `apps/ledger-api/ledger-app` | the Java compiler holds the controllers to them |
| 26 | a TypeScript client, generated; the Angular app uses it instead of its own interfaces | `libs/api-client` | Nx, through a target |
| 27 | a browsable page of the API, and a check that the running server still matches | inside the server | springdoc |

Notice that the contract does not belong to the server or to the browser. It sits in `libs/`, the workspace's folder for things that are not applications, because both applications depend on it. That is also why two different build tools read it. Maven builds the Java side, as it has since lesson 01. Nx looks after the workspace as a whole and runs the frontend's tools, as it has since lesson 15. Each of them gets one generator, and neither needs to know about the other: they meet only at the file. (Nx can also start Maven, as lesson 17's `nx serve ledger-api` showed: the site office sends the contractor. But the Java print run will be booked inside Maven's own build, so it happens however Maven was started.)

All of this lives in one folder under one git repository. That is what lets a contract change and the code on both sides that follows it go in as a single commit. A repository that holds several projects side by side like this is usually called a monorepo; lesson 32 explains why it needs a tool like Nx, and for now the picture is Figure 23.3.

## Reading a piece of the contract

The start of this lesson brings the first part of the contract, already written: the bank's own path and the account paths. You will write the rest. Before writing any, learn to read one operation.

The file is written in **YAML**, a text format for nested data in which indentation shows what belongs to what, the way it does in Python. A line `key: value` is one entry; a key followed by more-indented lines holds everything below it; a line starting with `- ` is an item of a list. If you picture a Python dictionary of dictionaries written without braces or quotes, you have YAML. Its finer rules are lookup.

Here is the account path from the start state, the description of `GET /api/accounts/{id}`:

```yaml libs/api-contract/openapi/ledger-api.yaml (excerpt)
  /api/accounts/{id}:
    parameters:
      - $ref: '#/components/parameters/AccountId'
    get:
      tags: [Accounts]
      summary: Get one account
      operationId: getAccount
      responses:
        '200':
          description: The account
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Account'
        '404':
          $ref: '#/components/responses/NotFound'
```

Do not read it line by line. Read it in four bands, top to bottom.

**The path.** The first line is the URL, with `{id}` standing for the account number, just as in lesson 04's controller. The parameters entry under it says what the id is, by pointing at a shared description of it; the next section explains the pointer. In the spec's words, the paths section lists "the available paths and operations for the API".

**The operation.** The next line, get, says this path answers the HTTP method GET. One path can carry several methods, each with its own block; OpenAPI calls each one an **operation**. Lesson 12's transfer (a POST) is one operation; reading one account (this GET) is another.

**The names.** Three lines inside the operation name it. The summary is a sentence for people. `operationId: getAccount` is the operation's name for machines, and the tag puts it in a group called Accounts. These last two matter more than they look: the generators turn them into names in code, as a later section shows.

**The replies.** Under `responses` is every reply the operation can give, keyed by status code. The 200 reply sends JSON whose shape is the schema called Account.

The 404 reply is the one described under the name NotFound, elsewhere in the file. Status codes are written in quotes, `'200'`, so that YAML does not read them as numbers; the whole file does it, and so should you.

So the operation says, in full: "GET on `/api/accounts/{id}` is called `getAccount`, belongs to the Accounts group, and answers either 200 with an Account or 404 with the standard not-found reply." Every operation in the file has these four bands, and once you can find them you can read any OpenAPI file you will meet.

### A schema is the shape of one JSON value

The 200 reply names a **schema**: the description of one JSON value, its type and its fields. Here is `Account`, from the same file:

```yaml libs/api-contract/openapi/ledger-api.yaml (excerpt)
    Account:
      type: object
      required: [id, ownerName, balance, openedAt]
      properties:
        id:
          type: integer
          format: int64
          readOnly: true
          example: 1
        ownerName:
          type: string
          example: Alice
        balance:
          $ref: '#/components/schemas/Money'
        openedAt:
          type: string
          format: date-time
          example: "2026-01-05T09:00:00Z"
```

Read it in the same spirit. `type: object` means a JSON object, the kind in curly braces. Each entry under properties is one field: its name, then its type. The list after required names the fields that are always present.

The remaining words adjust a type, and they are lookup. An int64 is a 64-bit integer (a Java long); a date-time is a string that holds a timestamp; read-only means the server sends the field and a client never does; an example is a sample value for documentation. The reading you need to own is: an object, these fields, these types, these always present.

:::worked From the schema to the bytes on the wire
Using only the operation and the `Account` schema above, predict what `GET /api/accounts/1` sends back for Alice, then compare with the server.

**Solution.** Walk the reply's description, one row per field:

| Field | Schema says | So on the wire |
|---|---|---|
| `id` | integer | a JSON number: `1` |
| `ownerName` | string | `"Alice"` |
| `balance` | `Money`, which is a string (next sections) | `"100.00"`, in quotes |
| `openedAt` | string, date-time | `"2026-01-05T09:00:00Z"` |

All four are required, so all four are present. The prediction is exactly the line curl printed at the start of this lesson, byte for byte. The schema was written from the server's record and from that response, which is why they agree.
:::

That is the skill this lesson asks you to own: read a path and its schemas, and say what JSON crosses the wire. Writing the YAML is a matter of copying the patterns already in the file, and the exact keywords are lookup.

## Components: write a shape once, point at it from everywhere

The account path did not spell out the `Account` schema where it used it. It wrote `$ref: '#/components/schemas/Account'` and nothing else. That line is a pointer.

An OpenAPI file has two main sections. Under `paths` sit the operations. Under `components` sit the reusable pieces: in the spec's words, it "holds a set of reusable objects for different aspects of the OAS".

Ledger's file keeps three kinds of reusable piece there: schemas (shapes of JSON values, like Account), whole replies (like the standard 404), and parameters (like the account id in the path).

A **`$ref`** (reference) points from where something is used to where it is defined. Read the text after it as a path through the file. The `#` is the top of this same file, and each word after a slash is one key further in.

So `'#/components/schemas/Account'` means "go to the top, then into components, then schemas, then Account, and use what you find there". It is the same idea as a variable in Python: define once, use by name. If the Account shape ever changes, it changes in one place, and every operation that points at it follows.

```diagram
{
  "figure": "23.4",
  "type": "tree",
  "direction": "down",
  "width": 520,
  "caption": "An OpenAPI file is a tree: `paths` holds the operations, `components` holds everything shared, and `$ref` pointers run from the first to the second.",
  "look": "Look at the crimson operation, the deposit you write today: the only things it spells out are its own names. Its body and its error replies are pointers into components.",
  "legend": [
    { "role": "build", "label": "a section of the file" },
    { "role": "neutral", "label": "an entry in it" }
  ],
  "root": { "label": "ledger-api.yaml", "sub": "openapi · info · servers · tags", "role": "build", "mono": true, "children": [
    { "label": "paths", "role": "build", "mono": true, "children": [
      { "label": "post …/deposits", "sub": "operationId: deposit", "role": "neutral", "mono": true, "accent": true }
    ] },
    { "label": "components", "role": "build", "mono": true, "children": [
      { "label": "parameters", "sub": "AccountId", "role": "neutral", "mono": true },
      { "label": "responses", "sub": "NotFound …", "role": "neutral", "mono": true },
      { "label": "schemas", "sub": "Money · Account …", "role": "neutral", "mono": true }
    ] }
  ] }
}
```

The lines at the very top of the file say which version of the OpenAPI language it is written in (3.0.3, the version the generators of lessons 24 and 26 support best), give the API a title and a server address, and list the groups. Treat them as the standard opening of every OpenAPI file, the way you treated the first lines of a POM in lesson 02.

### The error replies: lesson 06's rejection slip, written into the contract

Lesson 06 gave the server one standard rejection slip: every refusal goes out as a problem document, with the same five standard fields (type, title, status, detail, instance) plus extra fields for particular problems, and with its own content type so a client can tell a refusal from its header alone. Lesson 06 promised that the contract would declare it. It already does, in the start state, and it is the clearest example of pointers at work.

Follow the 404 of `getAccount` through the file:

```diagram
{
  "figure": "23.5",
  "type": "boxes",
  "width": 520,
  "caption": "The 404 of one operation is two pointers deep: the operation names a shared reply, and the reply names the one problem schema every refusal uses.",
  "look": "Look at the crimson schema: every refusal in the contract ends there, whatever the status code. That is lesson 06's single rejection slip, now written down where both sides can read it.",
  "legend": [
    { "role": "build", "label": "in the contract" },
    { "role": "failure", "label": "on the wire" }
  ],
  "nodes": [
    { "id": "op", "label": "getAccount → '404'", "sub": "paths", "role": "build", "mono": true, "x": 0, "y": 0, "w": 240, "h": 44 },
    { "id": "resp", "label": "responses/NotFound", "sub": "application/problem+json", "role": "build", "mono": true, "x": 0, "y": 90, "w": 240, "h": 44 },
    { "id": "schema", "label": "schemas/ProblemDetail", "sub": "type · title · status · detail · instance", "role": "build", "mono": true, "accent": true, "x": 0, "y": 180, "w": 240, "h": 44 },
    { "id": "wire", "label": "404 reply", "sub": "{…,\"status\":404,…}", "role": "failure", "mono": true, "x": 320, "y": 180, "w": 200, "h": 44 }
  ],
  "edges": [
    { "from": "op", "to": "resp", "label": "$ref", "mono": true },
    { "from": "resp", "to": "schema", "label": "$ref", "mono": true },
    { "from": "schema", "to": "wire", "label": "shape of" }
  ]
}
```

Here are the two pieces as the start state ships them, trimmed to what matters:

```yaml libs/api-contract/openapi/ledger-api.yaml (excerpt)
  responses:
    NotFound:
      description: No such resource
      content:
        application/problem+json:
          schema:
            $ref: '#/components/schemas/ProblemDetail'

  schemas:
    ProblemDetail:
      type: object
      required: [type, title, status]
      properties:
        type:     { … }
        title:    { … }
        status:   { … }
        detail:   { … }
        instance: { … }
        errors:   { … }
      additionalProperties: true
```

Three things in it come straight from lesson 06. The content type is `application/problem+json`, the rejection slip's own type, not plain JSON. The errors field is the list of field-by-field complaints that lesson 06's validation refusals carry.

The third is the last line. `additionalProperties: true` means "other fields may appear too", and it is how the contract allows the extras a particular problem adds, such as the account id on a not-found slip, without listing every one. Here is the real reply, from the server at the start of this lesson:

```terminal
$ curl -s localhost:8080/api/accounts/99
{"detail":"No account with id 99","instance":"/api/accounts/99","status":404,"title":"Account not found","type":"https://ledger.dev/problems/account-not-found","accountId":99}
```

The five standard fields are the schema's; `accountId` is one of the extras. The file has three shared replies, for 400, 404 and 422, and all three point at the same schema.

The 422 is lesson 12's refusal on the bank's rules, such as insufficient funds. Lesson 12 parked "the refusals written into the contract file" for today: when you write the transfer operation, its 422 points at the shared reply `UnprocessableEntity`. This is what the server sends for it, with its own extras:

```terminal
$ curl -s -X POST localhost:8080/api/transfers -H 'Content-Type: application/json' -d '{"fromAccountId":1,"toAccountId":2,"amount":"500.00"}'
{"detail":"Account 1 is short by 375.0000","instance":"/api/transfers","status":422,"title":"Insufficient funds","type":"https://ledger.dev/problems/insufficient-funds","accountId":1,"shortfall":"375.00"}
```

(Alice had 125.00 at that moment, after a 25.00 deposit; 500.00 − 125.00 = 375.00.)

:::yourturn Write the deposit operation
Lesson 11's deposit is a POST to the path `/api/accounts/{id}/deposits`. Its body is a DepositRequest. It answers 201 with the new ledger line (a Transaction), 400 for an invalid body, and 404 for an unknown account. It belongs to the Accounts group, and its method should be called deposit.

Write the whole path entry, copying the shape of the account path and pointing at schemas and replies by `$ref`. Two things you have not seen yet. The method is written `post:`. A request body is described under `requestBody`, with the same nesting as a reply (content, then the media type, then the schema) and one extra line saying the body is required.
---
```yaml
  /api/accounts/{id}/deposits:
    parameters:
      - $ref: '#/components/parameters/AccountId'
    post:
      tags: [Accounts]
      summary: Deposit money into an account
      operationId: deposit
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/DepositRequest'
      responses:
        '201':
          description: The ledger entry that records the deposit
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Transaction'
        '400':
          $ref: '#/components/responses/BadRequest'
        '404':
          $ref: '#/components/responses/NotFound'
```

The four bands are all there: the path with its shared id, the method, the names, and the replies, where the two refusals are pointers to shared replies and only the 201 describes its own content. The summary and the description sentences are your own words; nothing checks them.

This is step 1 of the task: it goes into the file exactly like this. The two schemas it points at do not exist yet; you add them in step 3.
:::

## Money is a string, and the contract says so

Lesson 11 decided that money travels as a JSON string with two decimals, `"100.00"`, never as a JSON number, and parked "money in the contract file" for today. Here is the reason again in one line: a browser reads every JSON number as a binary floating-point value, which cannot hold most decimal amounts exactly. In the browser's JavaScript, `150.50 + 0.1 + 0.2` is `150.79999999999998`. A string keeps the exact digits, and only the server's `BigDecimal` does arithmetic on them.

The contract writes that decision once, as a shared schema, and every money field points at it:

```yaml libs/api-contract/openapi/ledger-api.yaml (excerpt)
    Money:
      description: A decimal amount as a string with two decimals. Never a floating-point number.
      type: string
      format: number
      pattern: '^-?\d+\.\d{2}$'
      example: "100.00"
```

`type: string` is what travels: text in quotes. `format: number` adds "and the text is a decimal number".

OpenAPI leaves the meaning of a format to the tools (the spec calls it "an open string-valued property"). The generators Ledger uses read string-plus-number as "a decimal": a `BigDecimal` in Java, and a plain string in TypeScript, so the browser never turns it into a float.

The pattern line is a regular expression for "digits, a dot, exactly two digits". Leave it as it is. It causes a real problem in lesson 25, and seeing that problem happen is part of that lesson.

Figure 23.6 shows what one schema becomes on each side. It looks ahead to lessons 24 and 26; the names in it are the real output of those lessons' generators.

```diagram
{
  "figure": "23.6",
  "type": "boxes",
  "width": 520,
  "height": 276,
  "caption": "Each property of the `Account` schema becomes one Java field and one TypeScript property, and each side reads the same line in its own language.",
  "look": "Look at the balance row: one pointer to `Money` becomes a `BigDecimal` on the left and a plain `string` on the right. Neither side ever gets a floating-point number.",
  "legend": [
    { "role": "build", "label": "ledger-api.yaml" },
    { "role": "backend", "label": "Account.java (lesson 24)" },
    { "role": "frontend", "label": "account.ts (lesson 26)" }
  ],
  "notes": [
    { "x": 0, "y": 0, "text": "Java" },
    { "x": 180, "y": 0, "text": "Account schema" },
    { "x": 370, "y": 0, "text": "TypeScript" }
  ],
  "nodes": [
    { "id": "yid", "label": "id: int64, readOnly", "role": "build", "mono": true, "x": 180, "y": 24, "w": 160, "h": 54 },
    { "id": "jid", "label": "Long id", "role": "backend", "mono": true, "x": 0, "y": 24, "w": 150, "h": 54 },
    { "id": "tid", "label": "readonly id: number", "role": "frontend", "mono": true, "x": 370, "y": 24, "w": 150, "h": 54 },
    { "id": "yown", "label": "ownerName: string", "role": "build", "mono": true, "x": 180, "y": 88, "w": 160, "h": 54 },
    { "id": "jown", "label": "String ownerName", "role": "backend", "mono": true, "x": 0, "y": 88, "w": 150, "h": 54 },
    { "id": "town", "label": "ownerName: string", "role": "frontend", "mono": true, "x": 370, "y": 88, "w": 150, "h": 54 },
    { "id": "ybal", "label": "balance: $ref Money", "sub": "string · format number", "role": "build", "mono": true, "accent": true, "x": 180, "y": 152, "w": 160, "h": 54 },
    { "id": "jbal", "label": "BigDecimal balance", "role": "backend", "mono": true, "x": 0, "y": 152, "w": 150, "h": 54 },
    { "id": "tbal", "label": "balance: string", "role": "frontend", "mono": true, "x": 370, "y": 152, "w": 150, "h": 54 },
    { "id": "yat", "label": "openedAt: date-time", "role": "build", "mono": true, "x": 180, "y": 216, "w": 160, "h": 54 },
    { "id": "jat", "label": "Instant openedAt", "role": "backend", "mono": true, "x": 0, "y": 216, "w": 150, "h": 54 },
    { "id": "tat", "label": "openedAt: string", "role": "frontend", "mono": true, "x": 370, "y": 216, "w": 150, "h": 54 }
  ],
  "edges": [
    { "from": "yid", "to": "jid", "style": "muted" }, { "from": "yid", "to": "tid", "style": "muted" },
    { "from": "yown", "to": "jown", "style": "muted" }, { "from": "yown", "to": "town", "style": "muted" },
    { "from": "ybal", "to": "jbal", "style": "muted" }, { "from": "ybal", "to": "tbal", "style": "muted" },
    { "from": "yat", "to": "jat", "style": "muted" }, { "from": "yat", "to": "tat", "style": "muted" }
  ]
}
```

:::trap The contract describes the wire; it does not police it
`type: string` tells the generators what to produce and tells every client what to send. It does not make the server refuse a JSON number. Send the deposit with `{"amount":25.5}`, a number without quotes, and today's server answers `201` anyway, because Jackson reads both `"25.00"` and `25.5` into a `BigDecimal` (lesson 11's record says so in its comment). Back to the branch: the printed form shows where the amount goes, but a customer can still hand in a slip written on the back of an envelope, and this clerk accepts it. Which rules of the contract the server actually enforces is lesson 25's subject.
:::

### Writing the schemas from the code

The deposit's body is lesson 11's record `DepositRequest(BigDecimal amount)`, with its one field required. Turned into a schema with the patterns above, it is short:

```yaml
    DepositRequest:
      type: object
      required: [amount]
      properties:
        amount:
          $ref: '#/components/schemas/Money'
```

The other new schemas follow the same recipe: one schema per record that crosses the wire, one property per record component, money as a pointer to Money, ids as 64-bit integers, timestamps as date-time strings, and every property required (Ledger's replies always carry every field).

Two of them look different. The transaction type is not an object but a string that may take only three values (deposit, transfer in, transfer out), and OpenAPI writes such a list of allowed values with `enum`. The page of history from lesson 14 is an object holding a list of transactions and a small object of page numbers, mirroring lesson 14's `PageResponse` exactly. The task gives all of them.

:::tryit With your assistant: schemas for an existing server
Writing schemas from records is a job an assistant does well. Paste lesson 12's transfer request and response records and ask for the matching OpenAPI 3.0 schemas in the style of Ledger's contract.

**Predict first.** Before reading the answer, write down the type you expect for `amount` and for `fromBalanceAfter`, and the name you expect for the schema of the reply.

**Where to look.** Three things. Every money field must be a `$ref` to `Money`, not `type: number` (the most common slip: an assistant sees `BigDecimal` and writes a number). The field names must be the record's, letter for letter. And any error reply must point at one of the shared responses, not at a new error shape. The task gives the answer key's version, `Transfer`, to compare with.
:::

## Names in the contract become names in the code

One pair of lines in your deposit operation needs a closer look. An **`operationId`** is, in the spec's words, a "unique string used to identify the operation. The id MUST be unique among all operations described in the API." The generators turn it into a method name. The operation's tag becomes the name of the class or interface the method lives in. You choose both now, and lessons 24 and 26 will use them.

:::worked From one operation to two signatures
What will the deposit operation you just wrote be called in Java and in TypeScript?

**Solution.** Take the three names in the operation, one row each. The right-hand columns are the real output of the generators at the end of lessons 24 and 26.

| In the contract | Java, lesson 24 | TypeScript, lesson 26 |
|---|---|---|
| tag `Accounts` | `interface AccountsApi` | `class AccountsService` |
| `operationId: deposit` | `ResponseEntity<Transaction> deposit(Long id, DepositRequest depositRequest)` | `deposit({ id, depositRequest }): Observable<Transaction>` |
| schema `DepositRequest` | `class DepositRequest` | `interface DepositRequest` |

The names agree across the two languages because both came from the same few words of YAML. You do not need to understand either signature yet. What matters is where each word came from.
:::

:::trap Renaming an operationId is not a harmless edit
Changing `operationId: deposit` to `operationId: makeDeposit` moves no URL, and the HTTP traffic stays byte for byte the same. Yet from lesson 25 on, every server class that implements the old method name and every browser call that uses it stops compiling. Treat operation ids, tags and schema names like the paths themselves: other code depends on them.
:::

## Checking the file, and what the check cannot see

Before any generator reads the contract, you want to know it obeys OpenAPI's rules: every pointer leads somewhere, every operation id is unique, every required section is present. The openapi-generator project ships a validator that does exactly that. Its `validate` command, in its documentation's words, "allows you to validate an input specification, optionally providing recommendations for error fixes or other improvements".

The validator is a Java program. The workspace runs it through an npm package that is already installed, openapi-generator-cli, which its documentation calls a "cross-platform wrapper around the .jar artifact": the first time it runs, it downloads the generator's jar and starts it with Java.

A small file at the workspace root, **`openapitools.json`**, tells the wrapper which version of the jar to use, 7.27.0, so every machine checks, and later generates, with the same version. In Python terms it is one pinned line in a requirements file, for one tool.

### The contract becomes an Nx project

You met Nx's `project.json` in lesson 17, when you edited the Angular app's serve target to use the proxy. A project's `project.json` names the project and lists its **targets**, the jobs Nx can run for it. The contract folder becomes a project of its own, with one target:

```json libs/api-contract/project.json
{
  "name": "api-contract",
  "$schema": "../../node_modules/nx/schemas/project-schema.json",
  "projectType": "library",
  "sourceRoot": "libs/api-contract/openapi",
  "tags": [],
  "targets": {
    "validate": {
      "executor": "nx:run-commands",
      "options": {
        "command": "npx openapi-generator-cli validate -i libs/api-contract/openapi/ledger-api.yaml"
      }
    }
  }
}
```

Read it in two bands. The top lines say "this folder is an Nx project called api-contract, and it is a library, not an application"; treat them as the standard opening of every `project.json`. The targets band says what matters: a target called validate whose job is to run one shell command, the validator, on the contract file.

In that band, `nx:run-commands` is Nx's way of saying "this target just runs a command". The command runs from the workspace root, which is why the file path in it starts at `libs/`, and its -i names the input file.

You run the target with `npx nx run api-contract:validate --output-style=static`. The first part reads as "run the validate target of the project api-contract". The option at the end only asks Nx to print the command's own output in your terminal; without it, Nx 24 shows a one-line summary and hides what the validator said. Lesson 26 adds a second target to this project, generate, and says more about how targets work.

Why make it an Nx target instead of typing the command? Because from now on the contract is part of the workspace's build. Lesson 26's generate target will run the validator first, and Nx knows which projects depend on this one.

### Grammar, not meaning

The validator checks grammar: whether the file is a correct OpenAPI document. It cannot check meaning: whether the document says what Ledger's server really does. Figure 23.7 puts the two cases side by side.

```diagram
{
  "figure": "23.7",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "The validator rejects a broken pointer but accepts a wrong type, so the lesson's second check compares the contract with what the server really sends.",
  "look": "Look at panel (b): the validator passes and the contract is still wrong. Only the shape check, which knows that `balance` travels as \"100.00\", turns it red.",
  "legend": [
    { "role": "build", "label": "contract and tools" },
    { "role": "failure", "label": "reported error" },
    { "role": "neutral", "label": "passes" }
  ],
  "panels": [
    { "title": "(a) `$ref: '#/components/schemas/TransferRequst'`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "y", "label": "ledger-api.yaml", "sub": "typo in one $ref", "role": "build", "mono": true, "x": 0, "y": 0, "w": 130, "h": 44 },
        { "id": "v", "label": "validate", "role": "build", "mono": true, "x": 195, "y": 0, "w": 130, "h": 44 },
        { "id": "r", "label": "Spec has 1 errors.", "role": "failure", "mono": true, "x": 375, "y": 0, "w": 145, "h": 44 }
      ],
      "edges": [ { "from": "y", "to": "v", "label": "-i", "mono": true }, { "from": "v", "to": "r" } ]
    } },
    { "title": "(b) `balance: { type: integer }`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "y", "label": "ledger-api.yaml", "sub": "wrong type", "role": "build", "mono": true, "x": 0, "y": 0, "w": 130, "h": 44 },
        { "id": "v", "label": "validate", "sub": "No validation issues", "role": "neutral", "mono": true, "x": 195, "y": 0, "w": 130, "h": 44 },
        { "id": "c", "label": "shape check", "sub": "wants string/number", "role": "failure", "accent": true, "x": 390, "y": 0, "w": 130, "h": 44 }
      ],
      "edges": [ { "from": "y", "to": "v", "label": "-i", "mono": true }, { "from": "v", "to": "c", "label": "then" } ]
    } }
  ]
}
```

When we misspelled one pointer, the validator said so and named the exact place:

```terminal
$ npx nx run api-contract:validate --output-style=static
Errors:
	- attribute paths.'/api/transfers'(post).requestBody.content.'application/json'.schema.#/components/schemas/TransferRequst is missing
Warnings:
	- Unused model: TransferRequest
[error] Spec has 1 errors.
```

Read the error as a path through the file, like a `$ref`: under paths, the transfers path, its POST operation, its request body, and the pointer that leads nowhere. The warning is the same mistake seen from the other end: a schema nobody points at.

On a correct file it prints `No validation issues detected.` and Nx adds a line saying the target ran successfully. But the same message appears when the account's balance is declared an integer: an integer field is perfectly legal OpenAPI.

So the lesson's check runs a second script after the validator, one that knows Ledger's real shapes (every money field must be string-plus-number, every 4xx must be a problem document, all seven operations must exist on the right paths). A contract is only as trustworthy as the comparison with the real server behind it.

:::tryit Break one pointer
After the task passes, find the pointer to Transaction in your deposit operation's 201 reply, delete the last letter of `Transaction`, and run the validate target again, with the option that prints its output.

**Predict first.** Does the command fail? Does the error name the deposit operation? Do you also get an "Unused model" warning this time?

**Where to look.** The block under Errors names the path to the broken pointer, starting at the deposits path and its POST operation, and ends "is missing". There is no "Unused model" warning, unlike the run above: Transaction is still used by the page of history, so nothing is left without a pointer. Put the letter back before you continue.
:::

:::yourturn Valid but wrong
For each edit, say whether the validator passes, and whether the lesson's shape check passes. (a) The account's balance declared `type: integer`. (b) The operation id deposit also given to the transfer operation. (c) A 404 key written without quotes.
---
(a) `validate` passes: an integer field is legal OpenAPI. The shape check fails; when we ran it, it printed `✘ Account.balance must be { type: string, format: number }`. This is the grammar-versus-meaning gap of Figure 23.7.

(b) `validate` fails, because the spec says an operation id "MUST be unique among all operations". When we ran it: `- attribute paths.'/api/transfers'(post).operationId is repeated` and `[error] Spec has 1 errors.`

(c) Both pass. YAML reads `404` as a number, and the validator accepts it; when we ran it, it printed `No validation issues detected.` and the shape check ended `Checked: the contract is complete and precise.` Quote the status codes anyway, as the rest of the file and the spec's own examples do: one style throughout is easier to read and to search.
:::

## Your task

The start of this lesson brings the contract file with the bank and account paths and every shared component: the account id, the three error replies, Money, Account, the problem schema and the rest. You complete the file and add two small JSON files. Everything you need is on this page; the schemas are written from the records of lessons 11, 12 and 14.

:::recipe
1. **Start the lesson, then open the contract.** Open the Build tab and press Start lesson in its Task tab; this brings the first part of the contract into your copy of Ledger. Then, in the IDE, open `libs/api-contract/openapi/ledger-api.yaml` and find the comment line that begins `# ---- Everything below this line is written in lesson 23`. Replace that whole line with your deposit operation from the Your turn "Write the deposit operation" (its solution is the exact text). Indent it by two spaces, like the account path above it, so it is one more entry under paths.

2. **Add the history and transfer operations** directly below the deposit, at the same indentation. This text completes the paths section. It describes lesson 14's history query, with its four optional query parameters, and lesson 12's transfer with its three refusals:

```yaml
  /api/accounts/{id}/transactions:
    parameters:
      - $ref: '#/components/parameters/AccountId'
    get:
      tags: [Transactions]
      summary: Transaction history, newest first
      operationId: listTransactions
      parameters:
        - name: page
          in: query
          description: Zero-based page number
          schema:
            type: integer
            format: int32
            minimum: 0
            default: 0
        - name: size
          in: query
          description: Page size (capped at 100 by the server)
          schema:
            type: integer
            format: int32
            minimum: 1
            maximum: 100
            default: 20
        - name: from
          in: query
          description: Only entries at or after this instant
          schema:
            type: string
            format: date-time
        - name: to
          in: query
          description: Only entries before this instant
          schema:
            type: string
            format: date-time
      responses:
        '200':
          description: One page of ledger entries
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/TransactionPage'
        '404':
          $ref: '#/components/responses/NotFound'

  /api/transfers:
    post:
      tags: [Transfers]
      summary: Move money between two accounts
      operationId: transfer
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/TransferRequest'
      responses:
        '201':
          description: The completed transfer
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Transfer'
        '400':
          $ref: '#/components/responses/BadRequest'
        '404':
          $ref: '#/components/responses/NotFound'
        '422':
          $ref: '#/components/responses/UnprocessableEntity'
```

3. **Add the schemas.** Further down, in the schemas section under components, find `OpenAccountRequest` and add the following directly after it, indented by four spaces like it. The first schema is the one from the section "Writing the schemas from the code"; the others follow the same recipe:

```yaml
    DepositRequest:
      type: object
      required: [amount]
      properties:
        amount:
          $ref: '#/components/schemas/Money'

    TransactionType:
      type: string
      enum: [DEPOSIT, TRANSFER_IN, TRANSFER_OUT]

    Transaction:
      description: One ledger line. balanceAfter is the account balance right after this entry.
      type: object
      required: [id, accountId, type, amount, balanceAfter, occurredAt, reference]
      properties:
        id:
          type: integer
          format: int64
          example: 42
        accountId:
          type: integer
          format: int64
          example: 1
        type:
          $ref: '#/components/schemas/TransactionType'
        amount:
          $ref: '#/components/schemas/Money'
        balanceAfter:
          $ref: '#/components/schemas/Money'
        occurredAt:
          type: string
          format: date-time
        reference:
          type: string
          example: LDG-3F2A-1

    PageMeta:
      type: object
      required: [number, size, totalElements, totalPages]
      properties:
        number:
          type: integer
          format: int32
          example: 0
        size:
          type: integer
          format: int32
          example: 20
        totalElements:
          type: integer
          format: int64
          example: 57
        totalPages:
          type: integer
          format: int32
          example: 3

    TransactionPage:
      type: object
      required: [content, page]
      properties:
        content:
          type: array
          items:
            $ref: '#/components/schemas/Transaction'
        page:
          $ref: '#/components/schemas/PageMeta'

    TransferRequest:
      type: object
      required: [fromAccountId, toAccountId, amount]
      properties:
        fromAccountId:
          type: integer
          format: int64
          example: 1
        toAccountId:
          type: integer
          format: int64
          example: 2
        amount:
          $ref: '#/components/schemas/Money'

    Transfer:
      type: object
      required: [reference, fromAccountId, toAccountId, amount, occurredAt, fromBalanceAfter, toBalanceAfter]
      properties:
        reference:
          type: string
          example: LDG-3F2A-1
        fromAccountId:
          type: integer
          format: int64
        toAccountId:
          type: integer
          format: int64
        amount:
          $ref: '#/components/schemas/Money'
        occurredAt:
          type: string
          format: date-time
        fromBalanceAfter:
          $ref: '#/components/schemas/Money'
        toBalanceAfter:
          $ref: '#/components/schemas/Money'
```

4. **Make the contract an Nx project.** Create `libs/api-contract/project.json` with exactly the content shown in the section "The contract becomes an Nx project". It gives the folder the `validate` target.

5. **Pin the generator's version.** Create `openapitools.json` at the workspace root (next to `package.json`) with this content. It tells the npm wrapper to use openapi-generator 7.27.0:

```json openapitools.json
{
  "$schema": "./node_modules/@openapitools/openapi-generator-cli/config.schema.json",
  "spaces": 2,
  "generator-cli": {
    "version": "7.27.0"
  }
}
```

6. **Validate.** In a terminal at the workspace root (`practice/`), run `npx nx run api-contract:validate --output-style=static`. It checks the file's grammar; the first run also downloads the generator's jar. Expect `No validation issues detected.` If it prints errors instead, read each one as a path through the file, as in the section "Grammar, not meaning", and fix the place it names (most often an indentation slip or a misspelled schema name).

7. **Check.** Press Check my work, or run `npm run check -- 23` in the course folder. It runs the validator, then the shape check, which ends "Checked: the contract is complete and precise."
:::

The shape check looks for: OpenAPI 3.0.x; the seven operation ids on the right method and path, each with one tag; money as string-plus-number in every money field; every 4xx reply a problem document; the `TransactionPage` shape; the 7.27.0 pin; and the `validate` target.

## Takeaways

1. Before this lesson, the browser and the server each kept a hand-made copy of every message, and nothing checked that the copies agreed; contract-first writes the messages once, in an OpenAPI file in `libs/api-contract`, and from lesson 24 on both sides are generated from it, so a disagreement stops the build instead of reaching Alice.
2. An OpenAPI file has operations under `paths` (a path, a method, an `operationId` and tag that become names in code, a body, and replies by status code) and shared shapes under `components`, connected by `$ref` pointers; reading one operation and its schemas tells you exactly what JSON crosses the wire.
3. The contract describes the wire and does not police it, and the validator checks grammar, not meaning: write the contract from what the server really sends, and keep a check that compares the two.

## Suggested reading

- [OpenAPI — Learn](https://learn.openapis.org/): the official short guide; read "Structure of an OpenAPI Description" and the page on references, which cover Figure 23.4 in the authors' own words.
- [OpenAPI Specification 3.0.3](https://spec.openapis.org/oas/v3.0.3): the reference for every keyword; look things up here (the Operation Object, the Components Object, the Schema Object) rather than reading it through.
- [openapi-generator — usage: validate](https://openapi-generator.tech/docs/usage#validate): the `validate` command used by the task.
- [openapi-generator — installation](https://openapi-generator.tech/docs/installation): the npm wrapper, and why it needs Java to run.
- [Nx — project configuration](https://nx.dev/docs/reference/project-configuration): what a `project.json` and its targets can say; lesson 26 returns to it.
