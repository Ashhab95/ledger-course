import { READ_ONLY, REPO_URL } from '../core/edition';
import { Component, OnInit, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CourseStore } from '../core/course.store';
import { Diagram } from '../shared/diagram';
import type { BoxNode } from '../../../../diagrams/src/index';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, Diagram],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class Dashboard implements OnInit {
  protected readonly store = inject(CourseStore);
  private readonly router = inject(Router);

  protected readonly progress = computed(() => this.store.progress());
  protected readonly map = computed(() => this.store.progress()?.map);
  protected readonly readOnly = READ_ONLY;
  protected readonly repoUrl = REPO_URL;
  protected readonly builtCount = computed(() => this.map()?.nodes.filter((n) => n.state === 'built').length ?? 0);
  protected readonly activeCount = computed(() => this.map()?.nodes.filter((n) => n.state === 'active').length ?? 0);
  protected readonly hasUnavailable = computed(() => this.store.lessons().some((l) => !l.available));
  protected readonly continueLabel = computed(() => {
    const p = this.store.progress();
    if (!p) return 'Continue';
    // the label names the lesson the button opens
    return `${p.passed === 0 && p.started === 0 && p.applied === 0 ? 'Start' : 'Continue'} lesson ${p.currentLesson}`;
  });

  ngOnInit(): void {
    this.store.activeLesson.set(undefined);
    void this.store.refresh();
  }

  /** Clicking a node on the map opens the first lesson of that part that is not passed yet. */
  onNodeClick(id: string): void {
    const node = this.map()?.nodes.find((n: BoxNode) => n.id === id);
    const lessons = node?.lessons ?? [];
    if (!lessons.length) return;
    const target = lessons.find((l) => this.store.lessonById(l)?.status !== 'passed') ?? lessons[0];
    void this.router.navigate(['/lesson', target]);
  }

  phaseState(p: { passed: number; total: number; lessons: Array<{ status: string }> }): 'done' | 'active' | 'todo' {
    if (p.total && p.passed === p.total) return 'done';
    if (p.lessons.some((l) => l.status !== 'not-started')) return 'active';
    return 'todo';
  }
}
