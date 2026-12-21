# The standing picture: Ledger as a bank branch

One picture family for the whole course (set in the pilot, lessons 00–02, 2026-12-20, after the cold-reader review).
Every lesson that needs an everyday image takes it from this table, with the SAME mapping. Do not reuse a picture
element for a different real thing, and do not introduce a new unrelated picture where this one can carry the idea.
A second picture is allowed only where the branch cannot carry an idea honestly; write it in the "Outside the
branch" table below so later lessons reuse it too.

Check every analogy against real behaviour before using it, and say in the text where the picture stops fitting.

## The branch while it is open (the running application)

| Picture element | Real thing | Introduced in | Notes / where the picture stops fitting |
|---|---|---|---|
| The bank branch | Ledger, the whole application | 00 | |
| Alice, Bob at the branch | the users | 00 | |
| The lobby counter, with its printed slips | the **frontend**: the Angular app in the browser | 00 | Alice controls the counter: she can fill in any slip she likes, so the counter cannot enforce rules. |
| A filled-in slip pushed through a window | an HTTP **request** | 00, 01 | |
| The reply slip passed back | an HTTP **response** | 01 | |
| The printed code in the reply's corner ("done", "nothing here", "we broke") | the **status code** (2xx, 4xx, 5xx) | 01 | |
| The building's street address | the machine's network address (`localhost` = "this building") | 01 | |
| A numbered window in the glass | a **port** | 01 | One window, one occupant: a second program cannot take the same port. |
| Everyone behind the glass | the **backend** (the server) | 00 | |
| Opening a window for business: someone holds window 8080 and takes in every slip | the **web server** (Tomcat) | 01 | With no clerk behind it (no controllers yet, lesson 01), every slip gets the standard reply "nothing here" (404). |
| Window shut, nobody there | no program holds the port: "Couldn't connect" | 01 | Different from a "nothing here" reply. |
| The guard at the door, who checks Alice's ID card | the **security** filter chain; the ID card is the token | 00 (named), 28 | |
| The window clerk, who reads a slip and turns it into an instruction for the bank | a **controller** | 00 (named), 04 | |
| The officer, who applies the bank's rules | a **service** | 00 (named), 03, 11–13 | The only place a rule like "enough money?" lives. |
| The archivist, who fetches and updates the ledger book | a **repository** | 00 (named), 09 | |
| The ledger book in the back room | the **database** | 00 | |
| The branch manager, who hires the staff and hands each one the colleagues and tools they need | the Spring **container** (Spring Framework) | 00, 03 | The officer says "I need an archivist"; the manager hands one over. Nobody hires their own colleague (no `new`). |
| The franchise kit: head office fits out a standard branch (windows, slip trays, procedures) for what you ordered, and you bring only the bank's own rules | **Spring Boot** | 00, 01 | Boot looks at which libraries are present and sets each one up; any default can be overridden (lesson 05). |
| One line on head office's order form that brings a whole fitted package ("a public counter": windows, slip handling, the reply printer) | a **starter** dependency | 01 | The order line itself contains nothing; it only names what to deliver (the starter jar holds no code). |
| A calculator on the clerk's desk, picked up when needed | a **library** (your code calls it) | 00 | |
| The branch's opening hours and queue system, which call a clerk to the window when a customer arrives | a **framework** (it calls your code) | 00 | |
| The building the branch operates in | the **JVM** | 00 | Nothing runs without it; it runs whatever staff is inside. |
| Staff and equipment from outside agencies (the window-service company, the slip printer) | **libraries** (jars): Tomcat, Jackson, … | 00 | |

## Before the branch opens (the build)

| Picture element | Real thing | Introduced in | Notes |
|---|---|---|---|
| The contractor who fits out the branch before opening | **Maven** (the build tool) | 00, 02 | Beside the stack: gone once the branch is open. |
| The plan handed to the contractor (says what, never how) | the **POM** (`pom.xml`) | 02 | |
| A plan that builds on head office's standard plan, adding to it | a POM's **parent** | 02 (named), 49 | |
| A part of the fit-out with its own plan (one section of the building) | a Maven **module** | 01 (word), 07 | |
| A supplier's catalogue number: supplier / product / edition | **coordinates**: groupId / artifactId / version | 02 | |
| The supplier's central warehouse | **Maven Central** | 02 | |
| Your own stockroom shelf, filled once and shared by every job you do | the **local repository** `~/.m2/repository` | 02 | Shared by every project on the machine. |
| A sealed, labelled box of parts | a **jar** | 00, 02 | |
| The packing label on the box | the jar's **manifest** | 02 | `Main-Class` = "open this door first". |
| The contractor's fixed sequence of phases (frame, inspect, hand over): asking for "hand over" means framing and inspection happen first | the **lifecycle** and its **phases** (compile, test, package) | 02 | Use Maven's word, phase. |
| The tradespeople the contractor sends to each phase (carpenter, inspector, packer) | **plugins** and their jobs (goals) | 02, 49 | A POM can hire an extra tradesperson for a phase. |
| An extra tradesperson for handover who packs the whole branch, staff and equipment included, into one shipping container with a foreman who unpacks it on arrival | Spring Boot's Maven plugin: `repackage` makes the executable jar; the foreman is the launcher | 02 | Never call the launcher a "starter". |
| The building inspection | running the tests | 02 | |
| The workshop floor with its offcuts | the `target` folder (disposable) | 02 | |

## Outside the branch (second pictures, only where the branch cannot carry the idea)

| Picture | Real thing | Introduced in | Why not the branch |
|---|---|---|---|
| A house under renovation: after redoing the kitchen you re-inspect the kitchen and the rooms that share its plumbing, not the whole house | Nx "affected" | 00 (one sentence), 32 | The branch picture has no notion of several buildings depending on each other; renovation is still "a building", so it sits close to the family. |

The contract (lesson 23) stays inside the branch: it is **the bank's printed slip form**, printed from one master
template, so the counter (frontend) and the window clerk (backend) read and write exactly the same fields.
