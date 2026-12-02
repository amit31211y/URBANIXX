import { NextResponse } from 'next/server';
import {
  computeContractTenureProtection,
  PUBLIC_DAVANGERE_CONTRACTORS,
} from '@/domain/davangereContractorsRegistry';
import { calculatePriorityScore } from '@/domain/priorityScore';
import { computeRoadReliabilityIndex, computeTruthfulConditionScore } from '@/domain/roadtraceEngine';
import { getEffectiveProviderKey } from '@/lib/adminApiKeys';
import { canPerformOfficerReview, getServerAdminSession } from '@/lib/adminAuth';
import { listReports } from '@/lib/communityStore';
import { getRoadtraceState } from '@/lib/roadtraceStore';

export interface AdminAiRecommendation {
  id: string;
  urgency: 'critical' | 'high' | 'medium';
  title: string;
  targetId: string;
  department: string;
  contractorName?: string;
  contractorPhone?: string;
  actionSummary: string;
  draftNotice: string;
}

export async function POST() {
  const session = await getServerAdminSession();
  if (!canPerformOfficerReview(session)) {
    return NextResponse.json({ error: '403 Forbidden: Admin session required.' }, { status: 403 });
  }

  const [reports, rtState] = await Promise.all([listReports(), getRoadtraceState()]);

  const openReports = reports
    .filter((r) => r.status !== 'resolved' && r.status !== 'rejected')
    .map((r) => ({
      report: r,
      score: r.overrideScore ?? calculatePriorityScore(r.priorityInputs).effectiveScore,
    }))
    .sort((a, b) => b.score - a.score);

  const recommendations: AdminAiRecommendation[] = [];

  // 1. Flag worst deteriorating corridors still under ACTIVE DLP WARRANTY -> call contractor immediately
  for (const sec of rtState.sections) {
    const cond = computeTruthfulConditionScore(sec);
    const dlp = computeContractTenureProtection({ section: sec, contractor: null });
    const pub = PUBLIC_DAVANGERE_CONTRACTORS.find((c) => c.linkedRoadSectionIds.includes(sec.id));

    if (cond.score < 60 && dlp.isUnderActiveContract) {
      recommendations.push({
        id: `ai-dlp-${sec.id}`,
        urgency: cond.score < 40 ? 'critical' : 'high',
        title: `Active DLP Defect Alert · ${sec.name} (Condition ${cond.score}/100)`,
        targetId: sec.id,
        department: sec.authority,
        contractorName: pub?.contractorName,
        contractorPhone: pub?.adminContactPhone,
        actionSummary: `Road has ${sec.recurringDefectsCount} repeat defects while under active ${sec.dlpMonths}-month DLP (${dlp.monthsRemaining} months remaining). Issue mandatory DLP rectification notice to contractor before approving any new municipal spend.`,
        draftNotice: `OFFICIAL DLP RECTIFICATION NOTICE (${sec.workOrderId ?? sec.id}): Premature distress recorded on ${sec.name} (Ward ${sec.wardNumber}). Under active Karnataka DLP (${dlp.monthsRemaining} months remaining until ${dlp.expiryDateIso?.slice(0, 10)}), ${pub?.contractorName ?? 'assigned contractor'} is directed to execute IRC:82 rectification and submit GPS-verified field proof within 72 hours.`,
      });
    }
  }

  // 2. Top open citizen issues ranked by live condition & SLA
  for (const item of openReports.slice(0, 4)) {
    const r = item.report;
    const rriMatch = rtState.sections.find(
      (s) =>
        r.corridor.toLowerCase().includes(s.locality.toLowerCase()) ||
        r.locationLabel.toLowerCase().includes(s.wardName.toLowerCase())
    );
    const pub = rriMatch
      ? PUBLIC_DAVANGERE_CONTRACTORS.find((c) => c.linkedRoadSectionIds.includes(rriMatch.id))
      : undefined;

    recommendations.push({
      id: `ai-rep-${r.id}`,
      urgency: item.score >= 80 ? 'critical' : item.score >= 65 ? 'high' : 'medium',
      title: `${r.title} (${item.score}/100 Priority)`,
      targetId: r.id,
      department: r.assignedDepartment ?? 'DCC Engineering Wing',
      contractorName: pub?.contractorName,
      contractorPhone: pub?.adminContactPhone,
      actionSummary: `${r.confirmations} citizen confirmations · GPS ${r.coordinate[1].toFixed(4)}°N, ${r.coordinate[0].toFixed(4)}°E · Assign field crew with ${item.score >= 80 ? '12h' : '24h'} SLA and require on-site geo-tagged After photo (≤75m) to close.`,
      draftNotice: `FIELD DISPATCH ORDER (${r.id}): ${r.assignedDepartment ?? 'DCC Field Team'} to inspect "${r.title}" at ${r.locationLabel} (${r.coordinate[1].toFixed(5)}°N, ${r.coordinate[0].toFixed(5)}°E). Capture on-site Live Camera or DSLR EXIF proof upon completion.`,
    });
  }

  // 3. Optional live cloud LLM executive summary when Gemini or OpenAI API key is configured
  const scoredCorridors = rtState.sections
    .map((s) => ({
      section: s,
      cond: computeTruthfulConditionScore(s),
      dlp: computeContractTenureProtection({ section: s, contractor: null }),
    }))
    .sort((a, b) => a.cond.score - b.cond.score);
  const worstA = scoredCorridors[0];
  const worstB = scoredCorridors[1];
  const criticalOpenCount = openReports.filter((x) => x.score >= 80).length;
  const sub60Count = scoredCorridors.filter((x) => x.cond.score < 60).length;

  let executiveBrief = `AI Operations Scan complete for ${session!.department}: ${openReports.length} active citizen issues (${criticalOpenCount} critical ≥80) and ${sub60Count} corridors below 60/100 condition. Prioritise ${worstA ? `${worstA.section.name} (${worstA.section.id}, Condition ${worstA.cond.score}/100, ${worstA.dlp.isUnderActiveContract ? 'Active DLP Warranty' : 'DLP Expired'})` : 'top ward distress'}${worstB ? ` and ${worstB.section.name} (${worstB.section.id}, Condition ${worstB.cond.score}/100, ${worstB.dlp.isUnderActiveContract ? 'Active DLP Warranty' : 'DLP Expired'})` : ''} immediately.`;
  let engineUsed = 'URBANIX Deterministic Engineering AI (IRC:82 + KPPP DLP)';

  const geminiKey = await getEffectiveProviderKey('gemini');
  if (geminiKey) {
    try {
      const prompt = `You are the Chief Municipal AI Officer for Davangere Smart City (URBANIX). Write a crisp 2-sentence executive action brief based on: ${openReports.length} open citizen issues (top: "${openReports[0]?.report.title ?? 'None'}" score ${openReports[0]?.score ?? 0}), worst road sections: ${rtState.sections
        .map((s) => `${s.id} ${s.name} cond=${computeTruthfulConditionScore(s).score} rri=${computeRoadReliabilityIndex(s).score ?? 'N/A'}`)
        .slice(0, 4)
        .join('; ')}. Focus on immediate field dispatch and active DLP warranty enforcement.`;
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(6000),
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
        }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const aiText = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (aiText && aiText.length > 30) {
          executiveBrief = aiText;
          engineUsed = 'Gemini 2.0 Flash + URBANIX Engineering AI';
        }
      }
    } catch {
      // keep deterministic brief cleanly
    }
  }

  return NextResponse.json({
    engineUsed,
    generatedAtIso: new Date().toISOString(),
    executiveBrief,
    recommendations: recommendations.slice(0, 6),
  });
}
