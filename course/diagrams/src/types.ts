/**
 * Diagram kit — spec types (see CLAUDE.md "The diagram kit").
 * Lessons embed one of these as JSON in a ```diagram fence; the dashboard uses a `boxes` spec for the Ledger map.
 * Zero runtime dependencies; usable from Node (tsx) and the browser (Angular).
 */

/** Role → fill mapping fixed course-wide (CLAUDE.md "Role → fill mapping"). */
export type Role = 'frontend' | 'backend' | 'build' | 'infra' | 'failure' | 'neutral';

export type EdgeStyle = 'primary' | 'muted' | 'accent' | 'dashed';
export type EdgeDir = 'fwd' | 'both' | 'none';

/** Dashboard-only highlight state for `boxes` nodes: built = all lessons passed · current = contains the lesson being worked on (the ONE accent) · active = in progress (dashed, UI accent) · muted = not started. */
export type NodeState = 'built' | 'current' | 'active' | 'muted';

export interface BoxNode {
  id: string;
  label: string;
  role?: Role;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Render the label in monospace (code identifiers). */
  mono?: boolean;
  /** The ONE thing being taught in this figure (crimson outline). At most one accent element per figure. */
  accent?: boolean;
  /** Small secondary line under the label (slate). */
  sub?: string;
  /** Dashed outline (e.g. "not yet created", optional). */
  dashed?: boolean;
  /** Dashboard highlight state. */
  state?: NodeState;
  /** Dashboard: lessons that build this part (e.g. ["01","02"]). Ignored by the renderer. */
  lessons?: string[];
}

export interface Point { x: number; y: number }

export interface BoxEdge {
  from: string;
  to: string;
  label?: string;
  style?: EdgeStyle;
  dir?: EdgeDir;
  /** Waypoints the edge passes through (orthogonal routing by hand). */
  via?: Point[];
  /** Position of the label along the path, 0..1 (default 0.5). */
  labelPos?: number;
  /** Extra nudge for the label pill. */
  labelOffset?: Point;
  /** Monospace label (e.g. "POST /transfers"). */
  mono?: boolean;
  /** Numbered step badge drawn at the label (e.g. 1, 2, 3 for a walkthrough). Works with or without `label`. */
  step?: number | string;
  /** Curved edge: peak offset in px, to the LEFT of the direction of travel (negative = right). Ignored when `via` is given. */
  curve?: number;
  /** Side for a self-loop (an edge whose `from` equals `to`). Default "top". */
  loop?: 'top' | 'right' | 'bottom' | 'left';
}

export interface BoxGroup {
  label: string;
  nodes: string[];
  role?: Role;
  /** Which end of the top strip the label sits at (default left); use "right" when an arrow enters the group at its top left. */
  align?: 'left' | 'right';
}

export interface Note {
  x: number;
  y: number;
  text: string;
  /** Wrap width in px (optional). */
  w?: number;
}

export interface LegendItem {
  label: string;
  role?: Role;
  line?: EdgeStyle;
  state?: NodeState;
  /** A box-outline sample (e.g. "dashed" = not yet created). */
  box?: 'dashed' | 'accent';
}

export interface DiagramBase {
  figure: string;
  caption: string;
  look: string;
  width?: number;
  legend?: LegendItem[];
  /** "compact" = a small inline figure: default width 300px instead of 468px, smaller caption. */
  size?: 'compact' | 'normal';
}

export interface BoxesSpec extends DiagramBase {
  type: 'boxes';
  nodes: BoxNode[];
  edges?: BoxEdge[];
  groups?: BoxGroup[];
  notes?: Note[];
  /** Explicit drawing height (default: computed from node extents). */
  height?: number;
}

export interface StackLayer {
  label: string;
  role?: Role;
  sub?: string;
  mono?: boolean;
  accent?: boolean;
  /** Optional id to reference from arrows/side (defaults to the label). */
  id?: string;
}

export interface StackArrow {
  /** Layer id/label or 0-based index. */
  from: string | number;
  to: string | number;
  label?: string;
  style?: EdgeStyle;
  dir?: EdgeDir;
  mono?: boolean;
  /** Numbered step badge at the label. */
  step?: number | string;
}

export interface StackSide {
  layer: string | number;
  text: string;
}

export interface StackSpec extends DiagramBase {
  type: 'stack';
  /** Top → bottom. */
  layers: StackLayer[];
  arrows?: StackArrow[];
  side?: StackSide[];
}

export interface TimelineSegment {
  from: number;
  to: number;
  label?: string;
  role?: Role;
  accent?: boolean;
  mono?: boolean;
}

export interface TimelineRow {
  label: string;
  segments: TimelineSegment[];
  mono?: boolean;
}

export interface TimelineTick {
  t: number;
  label?: string;
}

export interface TimelineMarker {
  t: number;
  label: string;
  accent?: boolean;
}

export interface TimelineSpec extends DiagramBase {
  type: 'timeline';
  rows: TimelineRow[];
  ticks?: Array<number | TimelineTick>;
  markers?: TimelineMarker[];
  /** Axis title under the ticks (e.g. "time →"). */
  axis?: string;
}

export interface SequenceActor {
  id: string;
  label: string;
  role?: Role;
  /** Small secondary line under the label. */
  sub?: string;
  mono?: boolean;
  accent?: boolean;
}

export interface SequenceMessage {
  from: string;
  /** Same as `from` = a self-call (drawn as a small loop beside the lifeline). */
  to: string;
  label?: string;
  /** "dashed" is the convention for a return/response. */
  style?: EdgeStyle;
  dir?: EdgeDir;
  mono?: boolean;
  step?: number | string;
}

export interface SequenceActivation {
  actor: string;
  /** 0-based message indexes: the bar runs from message `from` to message `to` (inclusive). */
  from: number;
  to: number;
}

export interface SequenceNote {
  /** Actor id, or two ids to span from one lifeline to another. */
  over: string | [string, string];
  /** 0-based index of the message the note follows (-1 or omitted = before the first message). */
  after?: number;
  text: string;
}

/** `sequence`: lifelines + labelled messages in time order (request/response walkthroughs across layers). */
export interface SequenceSpec extends DiagramBase {
  type: 'sequence';
  actors: SequenceActor[];
  messages: SequenceMessage[];
  activations?: SequenceActivation[];
  notes?: SequenceNote[];
}

/** A spec usable inside panels/compare (no figure/caption needed). */
export type SubSpec =
  | (Omit<SequenceSpec, keyof DiagramBase> & Partial<DiagramBase>)
  | (Omit<BoxesSpec, keyof DiagramBase> & Partial<DiagramBase>)
  | (Omit<StackSpec, keyof DiagramBase> & Partial<DiagramBase>)
  | (Omit<TreeSpec, keyof DiagramBase> & Partial<DiagramBase>)
  | (Omit<TimelineSpec, keyof DiagramBase> & Partial<DiagramBase>);

export interface Panel {
  title: string;
  spec: SubSpec;
}

export interface PanelRef {
  /** 0-based panel index. */
  panel: number;
  /** boxes: node id · stack: layer id or label · sequence: actor id. */
  node: string;
}

/** An arrow from an element in one panel to an element in another (e.g. "the same row, after the commit"). */
export interface PanelLink {
  from: PanelRef;
  to: PanelRef;
  label?: string;
  style?: EdgeStyle;
  dir?: EdgeDir;
  mono?: boolean;
  step?: number | string;
  /** Curve peak offset in px (left of travel; negative = right). */
  curve?: number;
}

export interface PanelsSpec extends DiagramBase {
  type: 'panels';
  panels: Panel[];
  /** Arrows between elements of different panels. */
  links?: PanelLink[];
  /** Force a layout; default: row if it fits, else wrap. */
  columns?: number;
}

export interface TreeNode {
  label: string;
  role?: Role;
  children?: TreeNode[];
  mono?: boolean;
  accent?: boolean;
  sub?: string;
  /** Dashed outline (e.g. optional / inferred). */
  dashed?: boolean;
  /** Label on the connector from the parent. */
  edge?: string;
}

export interface TreeSpec extends DiagramBase {
  type: 'tree';
  root: TreeNode;
  direction?: 'down' | 'right';
}

export interface CompareSpec extends DiagramBase {
  type: 'compare';
  left: Panel;
  right: Panel;
  verdict?: string;
}

export type DiagramSpec = BoxesSpec | StackSpec | TimelineSpec | PanelsSpec | TreeSpec | CompareSpec | SequenceSpec;
export type DiagramType = DiagramSpec['type'];

export interface RenderOptions {
  /** Prefix for SVG ids (markers) so several figures can share a page. */
  idPrefix?: string;
  /** Include <figcaption> + "Look at" paragraph (default true). */
  caption?: boolean;
  /** Return only the <svg> element (no <figure>). */
  bare?: boolean;
  /** Extra class on the <figure>. */
  className?: string;
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  /** Layout diagnostics that were auto-corrected (node widened, pill lifted off its edge) — worth a writer's look. */
  warnings?: string[];
}
