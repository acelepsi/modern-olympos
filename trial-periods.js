// Optional flags preserve legacy trial/verdict/closed documents without migration.
export function trialPeriods(trial){
 const known=trial&&['trial','verdict','closed'].includes(trial.status),final=!!trial&&(trial.status==='closed'||'verdictSummary' in trial);
 return {argumentsOpen:!!known&&!final&&(typeof trial.argumentsOpen==='boolean'?trial.argumentsOpen:trial.status==='trial'),votingOpen:!!known&&!final&&trial.votingClosed!==true&&(typeof trial.votingOpen==='boolean'?trial.votingOpen:trial.status==='verdict'),votingClosed:final||trial?.votingClosed===true,completed:final};
}
export function validBallot(data){return !!data&&Object.keys(data).length===3&&['guilty','not-guilty'].includes(data.choice)&&typeof data.reason==='string'&&data.reason.trim().length>=15&&data.reason.length<=2000&&typeof data.castAt?.toMillis==='function'&&Number.isFinite(data.castAt.toMillis())}
export function juryParticipation(assignments,profiles,ballots){
 const eligible=assignments.filter(row=>row.role==='juror'&&profiles.get(row.id)?.accountType==='student'&&profiles.get(row.id)?.active===true).map(row=>row.id),ids=new Set(eligible),valid=[],invalid=[],excluded=[];
 const seen=new Set();for(const row of ballots){if(seen.has(row.id))throw Error('Duplicate ballot document.');seen.add(row.id);if(!ids.has(row.id)){excluded.push(row.id);continue}if(validBallot(row.ballot))valid.push(row);else invalid.push(row.id)}
 return {eligible,valid,invalid,excluded,missing:eligible.length-valid.length,guilty:valid.filter(row=>row.ballot.choice==='guilty').length,notGuilty:valid.filter(row=>row.ballot.choice==='not-guilty').length};
}
