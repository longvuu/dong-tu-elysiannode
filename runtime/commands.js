// Chỉ truyền lệnh chơi, không truyền mã JS, tệp lưu hay hàm sửa trạng thái.
export const commands = new Set(`travelTo enterNode chooseActivity visitConsort leavePlace doErrand openSectLetter enterSectRealm sendExpedition contestSectRealm
openManor openTownFactions enterHaven closeSubPlace acceptTribeJob applyTribeGuest attackTribeCourt chooseManorAction manorMember waitHere
reopenPlace dismissRealmOpportunityNotice realmSplit dismissRealmSummary realmMove realmGo realmAct passGate chooseGateActivity dismissGate
doAction choose choosePursuit decideFate closeEncounter closeNotice answerGuardCall closeLongNotice resume enterSeclusionAsync
seclusion slayHeartDemon crafting exoticFlame fireAct breakthrough enterSeclusion attemptBreakthrough reforge lightFurnace
chooseCraftInsight upgradeItem dismantleItem useItem usePendingItem placePiece swapPiece removePiece removeAllPieces chooseMainIntent
chooseIntentBranch switchLoadout unlockLoadoutSlot swapBagSlots sortBag setLootSkip openCell recolorCell putInStorage takeFromStorage
storeInSect takeFromSect moveAllStorage sowSpiritField sowAllBeds harvestHerbs openEstateZone stockPen collectPen removePen
startBrew collectBrew doChore placeFormation removeFormation removeTeleportFormation fundFormations upgradeCaveDwelling setCavePaySource setSeatTending
acceptJob quitJob closeCaveScreen doStandingTask discardItem equipItem unequipItem chooseEnlightenment storeWaitingItem dropWaitingItem
dropAllWaitingItems combatAction mortalPickJob mortalOpen mortalNextYear mortalLeave mortalClose pvpPlan endCombat towerDismissLegacy
towerFight towerRetreat towerUsePill quickBattleTurn setAutoQuickBattle giveUp toggleItemLock setLoadoutItemsLocked shopSellBulk shopBuyBack
shopBuy shopOrder shopCollectOrder shopCancelOrder blackMarketTrade blackMarketSeek ensureStash toggleCarry resetCarry takeBack
discardStashItem ensureNpcFamiliars giftFamiliar takeBackFamiliar setSchool takeDisciple expelDisciple setDiscipleHome revealNpcRoot shopLookup
turnOnPursuer huntEnemy targetedHunt toggleNpcPin setMainConsort endCompanion inviteFriend talkTo giftTo debateWith
startDuel startDuet strike threaten drainPerson acceptFavor deliverFavor giveFavorItem startBond inviteCompanion
inviteHome removeLookupMark clearLookupMarks addMapNote editMapNote removeMapNote sectDonate shopSell shopChoose leaveShop
auctionBid auctionStalk auctionPass auctionNext auctionConsign auctionChoose leaveAuction questModeAct meetStaff adminDismissLeaderNote
adminInviteGuard adminCraftOrder adminSendErrand adminAttendantSell adminAttendantBuy adminAttendantStore adminRewardMerit adminDismissMeritLetter adminAssignOffice adminSetPolicy
adminBuild adminSetFocus adminEndow adminSetStyle adminRename adminDiscardEndowed adminSetSignature adminTakeGoods adminSetTributeKeep adminDeposit
adminWithdraw adminChoose adminSetHeirPick adminReturnHostage adminPlotRemote adminAscend adminAscendClan adminLecture adminSetHeir adminDepose
adminPick adminAscendTier adminClaim adminOpenBranch adminSetBranchKeeper adminCloseBranch adminSetEscort adminSetWorkshopGrade adminUpgradeWorkshop adminWorkShift
adminCommission adminCollectCommission buyShelf consign takeConsigned forceSale standCounter inspectHolding takeOwnerDraw rideCaravan
reclaimCargo sendReclaim adminAbdicate adminRecruit adminDeclareWar adminRally claimGrandWarReward adminDemandSubmission adminSendEnvoy adminSetTribute
adminGiftVassal adminReleaseVassal adminCutAlliance adminBetroth adminRenounceMarriage adminInviteGuest adminSetGuestPay adminDismissGuest adminRebuildCamp adminSetCrown
adminResign adminSuePeace adminPlot adminWarSpoils adminTakeWarLoot adminCloseWarLoot adminOpenFestival adminExpel invitePerson closeGateEnding
finishRealmTale stepThroughGate setLootSkipKind adminBreakAway`.split(/\s+/));
const actions = new Map([
  ['chan_dung', new Set(['chon','giu'])],
  ['linh_dien_quan_gia', new Set(['roll','thue','dat_ds','gia_han','duoi'])],
  ['dao_lu_tuong_tro', new Set(['tang','chon','cam','ket','to_tinh','hoa_giai','cai_dat','v3_khao_sat',
    'v3_tb_doc','v3_luan_hoi','v3_chot','v3_tran','v3_tc','v3_auto','v3_lui'])],
  ['tong_mon_mo_rong', new Set(['resolve_family_case','sect_vault_take','sect_vault_delete','sect_manual_issue',
    'sect_auto_issue_two','sect_supply_order','sect_supply_now'])],
]);
export function allowedMod(id, name) {
  return actions.get(id)?.has(name) === true;
}
// Các callback của HUD chỉ truyền tên thao tác; tra lại linh vật theo ID ở máy chủ.
export const contextActions = {
  'progress/contest': 'contestPick contestQuick contestWithdraw contestDirect contestWatch contestFinishWatch contestConcede closeContest',
  'progress/natal_act': 'refineNatalAct ascendNatalAct temperNatalAct releaseNatalAct mendNatalAct engraveNatalAct unengraveNatalAct devourNatalAct',
  'familiar/slots': 'equipFamiliar swapFamiliar unequipFamiliar',
  'familiar/familiar': 'releaseFamiliar', 'familiar/burial': 'buryFamiliar digFamiliar',
  'familiar/growth': 'feedFamiliar feedSwarmStones evolveFamiliar', 'familiar/ritual': 'startRitual',
  'familiar/capacity': 'upgradeFamiliarCapacity', 'familiar/parts': 'attachPart detachPart',
  'familiar/pet': 'interactPet feedPet', 'familiar/refine': 'feedRefine purgeBadPassive',
  'familiar/swarmKin': 'devourKin crownSwarm', 'familiar/grudge': 'refineGrudge',
  'familiar/possess': 'possessFamiliar releasePossess', 'familiar/transform': 'transformPet',
  'familiar/awaken': 'rerollInsight skipInsight chooseInsight installTalisman removeTalisman',
};
