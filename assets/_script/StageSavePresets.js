"use strict";

// Initial progress for the protected Stage Saves in development previews.
// One three-star double clear per day, including earned lobby claims.
// Unit kills use the wave rosters. Playtime includes the spawn schedule,
// 45 seconds per wave for planning and cleanup, and two minutes in the lobby.
// Equipment and talents start at their default levels with currency unspent.
var baselines = [
  { // Stage 1 cleared
    UserData: {
      goldNum: 39760,
      wallDefenseBestWave: 0,
      diamondNum: 610,
      powerNum: 25,
      energyItems: 0,
      energyItemUseRevision: 0,
      curStage: 2,
      maxStage: 2,
      maxOrder: 0,
      stageInfo: [7],
      rewardInfo: [7],
      functionUnlockInfo: [],
      followMode: 1,
      talentInfo: [],
      treasureInfo: [],
      shopInfo: [],
      personLevel: [1,1,1,1,1,1],
      version: 1,
      equipmentProgressionVersion: 1,
      heroEquipmentVersion: 1,
      secondaryEquipmentVersion: 1,
      shopState: {"version":1,"revision":2,"generation":1,"refreshCount":0,"dailyClaimed":true,"slots":[{"slotId":"legendary:0","relicId":120004,"quality":1,"bought":false},{"slotId":"legendary:1","relicId":120050,"quality":1,"bought":false},{"slotId":"rare:0","relicId":120049,"quality":3,"bought":false},{"slotId":"rare:1","relicId":120016,"quality":3,"bought":false},{"slotId":"rare:2","relicId":120018,"quality":3,"bought":false},{"slotId":"rare:3","relicId":120013,"quality":3,"bought":false},{"slotId":"common:0","relicId":120020,"quality":4,"bought":false},{"slotId":"common:1","relicId":120025,"quality":4,"bought":false},{"slotId":"common:2","relicId":120043,"quality":4,"bought":false},{"slotId":"common:3","relicId":120039,"quality":4,"bought":false},{"slotId":"common:4","relicId":120038,"quality":4,"bought":false},{"slotId":"common:5","relicId":120021,"quality":4,"bought":false}]}
    },
    MissionData: {
      listTime: {"Kill":218,"TreasureUp":0,"TalentUp":0,"EquipUp":0},
      achievementInfo: [{"type":1,"num":1,"reward":[111001]},{"type":11,"num":39,"reward":[]},{"type":8,"num":39760,"reward":[111084,111085]},{"type":2,"num":1,"reward":[]},{"type":12,"num":7,"reward":[111113,111114,111115]},{"type":9,"num":610,"reward":[111094,111095,111096]},{"type":3,"num":0,"reward":[111031]},{"type":10,"num":0,"reward":[111100,111101]}],
      achievementPoint: 250,
      achievementReward: [3,3,3,3,3],
      vesion: 1,
      taskInfo: {"id":4,"type":3,"num":0,"stage":0},
      quests: [{"id":4,"type":3,"num":0,"stage":0},{"id":5,"type":5,"num":0,"stage":0},{"id":6,"type":7,"num":0,"stage":0}],
      questCursor: 7
    },
    DailyData: {
      signDay: 0,
      signReward: 2,
      onlineTime: 707,
      onlineTimeReward: [1,1],
      subGameTime: [],
      vesion: 2
    },
    GuideData: {
      GroupId: 7,
      stepId: 0,
      tips: [],
      listTime: {}
    }
  },
  { // Stage 2 cleared
    UserData: {
      goldNum: 133040,
      wallDefenseBestWave: 0,
      diamondNum: 1560,
      powerNum: 25,
      energyItems: 0,
      energyItemUseRevision: 0,
      curStage: 3,
      maxStage: 3,
      maxOrder: 0,
      stageInfo: [7,7],
      rewardInfo: [7,7],
      functionUnlockInfo: [],
      followMode: 1,
      talentInfo: [],
      treasureInfo: [],
      shopInfo: [],
      personLevel: [1,1,1,1,1,1],
      version: 1,
      equipmentProgressionVersion: 1,
      heroEquipmentVersion: 1,
      secondaryEquipmentVersion: 1,
      shopState: {"version":1,"revision":4,"generation":2,"refreshCount":0,"dailyClaimed":true,"slots":[{"slotId":"legendary:0","relicId":120028,"quality":1,"bought":false},{"slotId":"legendary:1","relicId":120004,"quality":1,"bought":false},{"slotId":"rare:0","relicId":120013,"quality":3,"bought":false},{"slotId":"rare:1","relicId":120040,"quality":3,"bought":false},{"slotId":"rare:2","relicId":120017,"quality":3,"bought":false},{"slotId":"rare:3","relicId":120042,"quality":3,"bought":false},{"slotId":"common:0","relicId":120034,"quality":4,"bought":false},{"slotId":"common:1","relicId":120024,"quality":4,"bought":false},{"slotId":"common:2","relicId":120038,"quality":4,"bought":false},{"slotId":"common:3","relicId":120031,"quality":4,"bought":false},{"slotId":"common:4","relicId":120043,"quality":4,"bought":false},{"slotId":"common:5","relicId":120044,"quality":4,"bought":false}]}
    },
    MissionData: {
      listTime: {"Kill":556,"TreasureUp":0,"TalentUp":0,"EquipUp":0},
      achievementInfo: [{"type":1,"num":2,"reward":[111001,111002]},{"type":11,"num":110,"reward":[111107,111108]},{"type":8,"num":133040,"reward":[111084,111085,111086,111087,111088]},{"type":2,"num":2,"reward":[]},{"type":12,"num":14,"reward":[111113,111114,111115,111116,111117,111118,111119]},{"type":9,"num":1560,"reward":[111094,111095,111096,111097]},{"type":3,"num":0,"reward":[111031,111032]},{"type":10,"num":0,"reward":[111100,111101,111102]}],
      achievementPoint: 520,
      achievementReward: [3,3,3,3,3,3,3,3,3,3],
      vesion: 1,
      taskInfo: {"id":4,"type":3,"num":0,"stage":0},
      quests: [{"id":4,"type":3,"num":0,"stage":0},{"id":5,"type":5,"num":0,"stage":0},{"id":6,"type":7,"num":0,"stage":0}],
      questCursor: 7
    },
    DailyData: {
      signDay: 1,
      signReward: 2,
      onlineTime: 864,
      onlineTimeReward: [1,1],
      subGameTime: [],
      vesion: 2
    },
    GuideData: {
      GroupId: 7,
      stepId: 0,
      tips: [],
      listTime: {}
    }
  },
  { // Stage 3 cleared
    UserData: {
      goldNum: 410260,
      wallDefenseBestWave: 0,
      diamondNum: 2190,
      powerNum: 25,
      energyItems: 0,
      energyItemUseRevision: 0,
      curStage: 4,
      maxStage: 4,
      maxOrder: 0,
      stageInfo: [7,7,7],
      rewardInfo: [7,7,7],
      functionUnlockInfo: [],
      followMode: 1,
      talentInfo: [],
      treasureInfo: [],
      shopInfo: [],
      personLevel: [1,1,1,1,1,1],
      version: 1,
      equipmentProgressionVersion: 1,
      heroEquipmentVersion: 1,
      secondaryEquipmentVersion: 1,
      shopState: {"version":1,"revision":6,"generation":3,"refreshCount":0,"dailyClaimed":true,"slots":[{"slotId":"legendary:0","relicId":120050,"quality":1,"bought":false},{"slotId":"legendary:1","relicId":120006,"quality":1,"bought":false},{"slotId":"rare:0","relicId":120042,"quality":3,"bought":false},{"slotId":"rare:1","relicId":120030,"quality":3,"bought":false},{"slotId":"rare:2","relicId":120046,"quality":3,"bought":false},{"slotId":"rare:3","relicId":120013,"quality":3,"bought":false},{"slotId":"common:0","relicId":120025,"quality":4,"bought":false},{"slotId":"common:1","relicId":120044,"quality":4,"bought":false},{"slotId":"common:2","relicId":120031,"quality":4,"bought":false},{"slotId":"common:3","relicId":120047,"quality":4,"bought":false},{"slotId":"common:4","relicId":120036,"quality":4,"bought":false},{"slotId":"common:5","relicId":120021,"quality":4,"bought":false}]}
    },
    MissionData: {
      listTime: {"Kill":940,"TreasureUp":0,"TalentUp":0,"EquipUp":0},
      achievementInfo: [{"type":1,"num":3,"reward":[111001,111002,111003]},{"type":11,"num":191,"reward":[111107,111108]},{"type":8,"num":410260,"reward":[111084,111085,111086,111087,111088,111089,111090,111091,111092,111093]},{"type":2,"num":3,"reward":[]},{"type":12,"num":21,"reward":[111113,111114,111115,111116,111117,111118,111119,111120,111121,111122]},{"type":9,"num":2190,"reward":[111094,111095,111096,111097,111098]},{"type":3,"num":0,"reward":[111031,111032,111033]},{"type":10,"num":0,"reward":[111100,111101,111102,111103]}],
      achievementPoint: 790,
      achievementReward: [3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
      vesion: 1,
      taskInfo: {"id":4,"type":3,"num":0,"stage":0},
      quests: [{"id":4,"type":3,"num":0,"stage":0},{"id":5,"type":5,"num":0,"stage":0},{"id":6,"type":7,"num":0,"stage":0}],
      questCursor: 7
    },
    DailyData: {
      signDay: 2,
      signReward: 2,
      onlineTime: 869,
      onlineTimeReward: [1,1],
      subGameTime: [],
      vesion: 2
    },
    GuideData: {
      GroupId: 7,
      stepId: 0,
      tips: [],
      listTime: {}
    }
  },
  { // Stage 4 cleared
    UserData: {
      goldNum: 692180,
      wallDefenseBestWave: 0,
      diamondNum: 3180,
      powerNum: 25,
      energyItems: 0,
      energyItemUseRevision: 0,
      curStage: 5,
      maxStage: 5,
      maxOrder: 0,
      stageInfo: [7,7,7,7],
      rewardInfo: [7,7,7,7],
      functionUnlockInfo: [],
      followMode: 1,
      talentInfo: [],
      treasureInfo: [],
      shopInfo: [],
      personLevel: [1,1,1,1,1,1],
      version: 1,
      equipmentProgressionVersion: 1,
      heroEquipmentVersion: 1,
      secondaryEquipmentVersion: 1,
      shopState: {"version":1,"revision":8,"generation":4,"refreshCount":0,"dailyClaimed":true,"slots":[{"slotId":"legendary:0","relicId":120002,"quality":1,"bought":false},{"slotId":"legendary:1","relicId":120005,"quality":1,"bought":false},{"slotId":"rare:0","relicId":120040,"quality":3,"bought":false},{"slotId":"rare:1","relicId":120049,"quality":3,"bought":false},{"slotId":"rare:2","relicId":120013,"quality":3,"bought":false},{"slotId":"rare:3","relicId":120030,"quality":3,"bought":false},{"slotId":"common:0","relicId":120020,"quality":4,"bought":false},{"slotId":"common:1","relicId":120045,"quality":4,"bought":false},{"slotId":"common:2","relicId":120025,"quality":4,"bought":false},{"slotId":"common:3","relicId":120038,"quality":4,"bought":false},{"slotId":"common:4","relicId":120022,"quality":4,"bought":false},{"slotId":"common:5","relicId":120036,"quality":4,"bought":false}]}
    },
    MissionData: {
      listTime: {"Kill":1362,"TreasureUp":0,"TalentUp":0,"EquipUp":0},
      achievementInfo: [{"type":1,"num":4,"reward":[111001,111002,111003,111004]},{"type":11,"num":272,"reward":[111107,111108,111109]},{"type":8,"num":692180,"reward":[111084,111085,111086,111087,111088,111089,111090,111091,111092,111093]},{"type":2,"num":4,"reward":[]},{"type":12,"num":29,"reward":[111113,111114,111115,111116,111117,111118,111119,111120,111121,111122,111123,111124,111125,111126]},{"type":9,"num":3180,"reward":[111094,111095,111096,111097,111098]},{"type":3,"num":0,"reward":[111031,111032,111033,111034]},{"type":10,"num":0,"reward":[111100,111101,111102,111103]}],
      achievementPoint: 1060,
      achievementReward: [3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
      vesion: 1,
      taskInfo: {"id":4,"type":3,"num":0,"stage":0},
      quests: [{"id":4,"type":3,"num":0,"stage":0},{"id":5,"type":5,"num":0,"stage":0},{"id":6,"type":7,"num":0,"stage":0}],
      questCursor: 7
    },
    DailyData: {
      signDay: 3,
      signReward: 2,
      onlineTime: 880,
      onlineTimeReward: [1,1],
      subGameTime: [],
      vesion: 2
    },
    GuideData: {
      GroupId: 7,
      stepId: 0,
      tips: [],
      listTime: {}
    }
  },
  { // Stage 5 cleared
    UserData: {
      goldNum: 1138860,
      wallDefenseBestWave: 0,
      diamondNum: 3930,
      powerNum: 25,
      energyItems: 0,
      energyItemUseRevision: 0,
      curStage: 6,
      maxStage: 6,
      maxOrder: 0,
      stageInfo: [7,7,7,7,7],
      rewardInfo: [7,7,7,7,7],
      functionUnlockInfo: [],
      followMode: 1,
      talentInfo: [],
      treasureInfo: [],
      shopInfo: [],
      personLevel: [1,1,1,1,1,1],
      version: 1,
      equipmentProgressionVersion: 1,
      heroEquipmentVersion: 1,
      secondaryEquipmentVersion: 1,
      shopState: {"version":1,"revision":10,"generation":5,"refreshCount":0,"dailyClaimed":true,"slots":[{"slotId":"legendary:0","relicId":120005,"quality":1,"bought":false},{"slotId":"legendary:1","relicId":120003,"quality":1,"bought":false},{"slotId":"rare:0","relicId":120030,"quality":3,"bought":false},{"slotId":"rare:1","relicId":120016,"quality":3,"bought":false},{"slotId":"rare:2","relicId":120049,"quality":3,"bought":false},{"slotId":"rare:3","relicId":120029,"quality":3,"bought":false},{"slotId":"common:0","relicId":120044,"quality":4,"bought":false},{"slotId":"common:1","relicId":120021,"quality":4,"bought":false},{"slotId":"common:2","relicId":120038,"quality":4,"bought":false},{"slotId":"common:3","relicId":120039,"quality":4,"bought":false},{"slotId":"common:4","relicId":120035,"quality":4,"bought":false},{"slotId":"common:5","relicId":120031,"quality":4,"bought":false}]}
    },
    MissionData: {
      listTime: {"Kill":1883,"TreasureUp":0,"TalentUp":0,"EquipUp":0},
      achievementInfo: [{"type":1,"num":5,"reward":[111001,111002,111003,111004,111005]},{"type":11,"num":365,"reward":[111107,111108,111109]},{"type":8,"num":1138860,"reward":[111084,111085,111086,111087,111088,111089,111090,111091,111092,111093]},{"type":2,"num":5,"reward":[111016]},{"type":12,"num":37,"reward":[111113,111114,111115,111116,111117,111118,111119,111120,111121,111122,111123,111124,111125,111126,111127,111128,111129,111130]},{"type":9,"num":3930,"reward":[111094,111095,111096,111097,111098]},{"type":3,"num":0,"reward":[111031,111032,111033,111034,111035]},{"type":10,"num":0,"reward":[111100,111101,111102,111103,111104]}],
      achievementPoint: 1350,
      achievementReward: [3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
      vesion: 1,
      taskInfo: {"id":4,"type":3,"num":0,"stage":0},
      quests: [{"id":4,"type":3,"num":0,"stage":0},{"id":5,"type":5,"num":0,"stage":0},{"id":6,"type":7,"num":0,"stage":0}],
      questCursor: 7
    },
    DailyData: {
      signDay: 4,
      signReward: 2,
      onlineTime: 1051,
      onlineTimeReward: [1,1,1],
      subGameTime: [],
      vesion: 2
    },
    GuideData: {
      GroupId: 7,
      stepId: 0,
      tips: [],
      listTime: {}
    }
  },
  { // Stage 6 cleared
    UserData: {
      goldNum: 2202780,
      wallDefenseBestWave: 0,
      diamondNum: 5140,
      powerNum: 25,
      energyItems: 0,
      energyItemUseRevision: 0,
      curStage: 7,
      maxStage: 7,
      maxOrder: 0,
      stageInfo: [7,7,7,7,7,7],
      rewardInfo: [7,7,7,7,7,7],
      functionUnlockInfo: [],
      followMode: 1,
      talentInfo: [],
      treasureInfo: [],
      shopInfo: [],
      personLevel: [1,1,1,1,1,1],
      version: 1,
      equipmentProgressionVersion: 1,
      heroEquipmentVersion: 1,
      secondaryEquipmentVersion: 1,
      shopState: {"version":1,"revision":12,"generation":6,"refreshCount":0,"dailyClaimed":true,"slots":[{"slotId":"legendary:0","relicId":120003,"quality":1,"bought":false},{"slotId":"legendary:1","relicId":120002,"quality":1,"bought":false},{"slotId":"rare:0","relicId":120040,"quality":3,"bought":false},{"slotId":"rare:1","relicId":120012,"quality":3,"bought":false},{"slotId":"rare:2","relicId":120019,"quality":3,"bought":false},{"slotId":"rare:3","relicId":120016,"quality":3,"bought":false},{"slotId":"common:0","relicId":120034,"quality":4,"bought":false},{"slotId":"common:1","relicId":120038,"quality":4,"bought":false},{"slotId":"common:2","relicId":120024,"quality":4,"bought":false},{"slotId":"common:3","relicId":120047,"quality":4,"bought":false},{"slotId":"common:4","relicId":120044,"quality":4,"bought":false},{"slotId":"common:5","relicId":120035,"quality":4,"bought":false}]}
    },
    MissionData: {
      listTime: {"Kill":2404,"TreasureUp":0,"TalentUp":0,"EquipUp":0},
      achievementInfo: [{"type":1,"num":6,"reward":[111001,111002,111003,111004,111005,111006]},{"type":11,"num":436,"reward":[111107,111108,111109,111110]},{"type":8,"num":2202780,"reward":[111084,111085,111086,111087,111088,111089,111090,111091,111092,111093]},{"type":2,"num":6,"reward":[111016]},{"type":12,"num":44,"reward":[111113,111114,111115,111116,111117,111118,111119,111120,111121,111122,111123,111124,111125,111126,111127,111128,111129,111130,111131,111132]},{"type":9,"num":5140,"reward":[111094,111095,111096,111097,111098,111099]},{"type":3,"num":0,"reward":[111031,111032,111033,111034,111035,111036]},{"type":10,"num":0,"reward":[111100,111101,111102,111103,111104]}],
      achievementPoint: 1640,
      achievementReward: [3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
      vesion: 1,
      taskInfo: {"id":4,"type":3,"num":0,"stage":0},
      quests: [{"id":4,"type":3,"num":0,"stage":0},{"id":5,"type":5,"num":0,"stage":0},{"id":6,"type":7,"num":0,"stage":0}],
      questCursor: 7
    },
    DailyData: {
      signDay: 5,
      signReward: 2,
      onlineTime: 1096,
      onlineTimeReward: [1,1,1],
      subGameTime: [],
      vesion: 2
    },
    GuideData: {
      GroupId: 7,
      stepId: 0,
      tips: [],
      listTime: {}
    }
  },
  { // Stage 7 cleared
    UserData: {
      goldNum: 3770680,
      wallDefenseBestWave: 0,
      diamondNum: 5830,
      powerNum: 25,
      energyItems: 0,
      energyItemUseRevision: 0,
      curStage: 8,
      maxStage: 8,
      maxOrder: 0,
      stageInfo: [7,7,7,7,7,7,7],
      rewardInfo: [7,7,7,7,7,7,7],
      functionUnlockInfo: [],
      followMode: 1,
      talentInfo: [],
      treasureInfo: [{"id":120001,"level":1,"frame":1}],
      shopInfo: [],
      personLevel: [1,1,1,1,1,1],
      version: 1,
      equipmentProgressionVersion: 1,
      heroEquipmentVersion: 1,
      secondaryEquipmentVersion: 1,
      shopState: {"version":1,"revision":14,"generation":7,"refreshCount":0,"dailyClaimed":true,"slots":[{"slotId":"legendary:0","relicId":120028,"quality":1,"bought":false},{"slotId":"legendary:1","relicId":120050,"quality":1,"bought":false},{"slotId":"rare:0","relicId":120015,"quality":3,"bought":false},{"slotId":"rare:1","relicId":120029,"quality":3,"bought":false},{"slotId":"rare:2","relicId":120016,"quality":3,"bought":false},{"slotId":"rare:3","relicId":120046,"quality":3,"bought":false},{"slotId":"common:0","relicId":120020,"quality":4,"bought":false},{"slotId":"common:1","relicId":120034,"quality":4,"bought":false},{"slotId":"common:2","relicId":120044,"quality":4,"bought":false},{"slotId":"common:3","relicId":120025,"quality":4,"bought":false},{"slotId":"common:4","relicId":120043,"quality":4,"bought":false},{"slotId":"common:5","relicId":120022,"quality":4,"bought":false}]}
    },
    MissionData: {
      listTime: {"Kill":3046,"TreasureUp":0,"TalentUp":0,"EquipUp":0},
      achievementInfo: [{"type":1,"num":7,"reward":[111001,111002,111003,111004,111005,111006,111007]},{"type":11,"num":562,"reward":[111107,111108,111109,111110]},{"type":8,"num":3770680,"reward":[111084,111085,111086,111087,111088,111089,111090,111091,111092,111093]},{"type":2,"num":7,"reward":[111016]},{"type":12,"num":52,"reward":[111113,111114,111115,111116,111117,111118,111119,111120,111121,111122,111123,111124,111125,111126,111127,111128,111129,111130,111131,111132]},{"type":9,"num":5830,"reward":[111094,111095,111096,111097,111098,111099]},{"type":3,"num":0,"reward":[111031,111032,111033,111034,111035,111036,111037]},{"type":10,"num":0,"reward":[111100,111101,111102,111103,111104]}],
      achievementPoint: 1930,
      achievementReward: [3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
      vesion: 1,
      taskInfo: {"id":4,"type":3,"num":0,"stage":0},
      quests: [{"id":4,"type":3,"num":0,"stage":0},{"id":5,"type":5,"num":0,"stage":0},{"id":6,"type":7,"num":0,"stage":0}],
      questCursor: 7
    },
    DailyData: {
      signDay: 6,
      signReward: 2,
      onlineTime: 1048,
      onlineTimeReward: [1,1,1],
      subGameTime: [],
      vesion: 2
    },
    GuideData: {
      GroupId: 7,
      stepId: 0,
      tips: [],
      listTime: {}
    }
  },
  { // Stage 8 cleared
    UserData: {
      goldNum: 5580140,
      wallDefenseBestWave: 0,
      diamondNum: 6620,
      powerNum: 25,
      energyItems: 0,
      energyItemUseRevision: 0,
      curStage: 9,
      maxStage: 9,
      maxOrder: 0,
      stageInfo: [7,7,7,7,7,7,7,7],
      rewardInfo: [7,7,7,7,7,7,7,7],
      functionUnlockInfo: [],
      followMode: 1,
      talentInfo: [],
      treasureInfo: [{"id":120001,"level":1,"frame":1}],
      shopInfo: [],
      personLevel: [1,1,1,1,1,1],
      version: 1,
      equipmentProgressionVersion: 1,
      heroEquipmentVersion: 1,
      secondaryEquipmentVersion: 1,
      shopState: {"version":1,"revision":16,"generation":8,"refreshCount":0,"dailyClaimed":true,"slots":[{"slotId":"legendary:0","relicId":120001,"quality":1,"bought":false},{"slotId":"legendary:1","relicId":120004,"quality":1,"bought":false},{"slotId":"rare:0","relicId":120030,"quality":3,"bought":false},{"slotId":"rare:1","relicId":120014,"quality":3,"bought":false},{"slotId":"rare:2","relicId":120042,"quality":3,"bought":false},{"slotId":"rare:3","relicId":120012,"quality":3,"bought":false},{"slotId":"common:0","relicId":120035,"quality":4,"bought":false},{"slotId":"common:1","relicId":120038,"quality":4,"bought":false},{"slotId":"common:2","relicId":120027,"quality":4,"bought":false},{"slotId":"common:3","relicId":120044,"quality":4,"bought":false},{"slotId":"common:4","relicId":120021,"quality":4,"bought":false},{"slotId":"common:5","relicId":120024,"quality":4,"bought":false}]}
    },
    MissionData: {
      listTime: {"Kill":3632,"TreasureUp":0,"TalentUp":0,"EquipUp":0},
      achievementInfo: [{"type":1,"num":8,"reward":[111001,111002,111003,111004,111005,111006,111007,111008]},{"type":11,"num":700,"reward":[111107,111108,111109,111110,111111]},{"type":8,"num":5580140,"reward":[111084,111085,111086,111087,111088,111089,111090,111091,111092,111093]},{"type":2,"num":8,"reward":[111016]},{"type":12,"num":59,"reward":[111113,111114,111115,111116,111117,111118,111119,111120,111121,111122,111123,111124,111125,111126,111127,111128,111129,111130,111131,111132]},{"type":9,"num":6620,"reward":[111094,111095,111096,111097,111098,111099]},{"type":3,"num":0,"reward":[111031,111032,111033,111034,111035,111036,111037,111038]},{"type":10,"num":0,"reward":[111100,111101,111102,111103,111104,111105]}],
      achievementPoint: 2230,
      achievementReward: [3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
      vesion: 1,
      taskInfo: {"id":4,"type":3,"num":0,"stage":0},
      quests: [{"id":4,"type":3,"num":0,"stage":0},{"id":5,"type":5,"num":0,"stage":0},{"id":6,"type":7,"num":0,"stage":0}],
      questCursor: 7
    },
    DailyData: {
      signDay: 7,
      signReward: 0,
      onlineTime: 1078,
      onlineTimeReward: [1,1,1],
      subGameTime: [],
      vesion: 2
    },
    GuideData: {
      GroupId: 7,
      stepId: 0,
      tips: [],
      listTime: {}
    }
  },
  { // Stage 9 cleared
    UserData: {
      goldNum: 7568300,
      wallDefenseBestWave: 0,
      diamondNum: 7300,
      powerNum: 25,
      energyItems: 0,
      energyItemUseRevision: 0,
      curStage: 10,
      maxStage: 10,
      maxOrder: 0,
      stageInfo: [7,7,7,7,7,7,7,7,7],
      rewardInfo: [7,7,7,7,7,7,7,7,7],
      functionUnlockInfo: [],
      followMode: 1,
      talentInfo: [],
      treasureInfo: [{"id":120001,"level":1,"frame":1}],
      shopInfo: [],
      personLevel: [1,1,1,1,1,1],
      version: 1,
      equipmentProgressionVersion: 1,
      heroEquipmentVersion: 1,
      secondaryEquipmentVersion: 1,
      shopState: {"version":1,"revision":18,"generation":9,"refreshCount":0,"dailyClaimed":true,"slots":[{"slotId":"legendary:0","relicId":120028,"quality":1,"bought":false},{"slotId":"legendary:1","relicId":120006,"quality":1,"bought":false},{"slotId":"rare:0","relicId":120042,"quality":3,"bought":false},{"slotId":"rare:1","relicId":120016,"quality":3,"bought":false},{"slotId":"rare:2","relicId":120029,"quality":3,"bought":false},{"slotId":"rare:3","relicId":120046,"quality":3,"bought":false},{"slotId":"common:0","relicId":120047,"quality":4,"bought":false},{"slotId":"common:1","relicId":120020,"quality":4,"bought":false},{"slotId":"common:2","relicId":120026,"quality":4,"bought":false},{"slotId":"common:3","relicId":120022,"quality":4,"bought":false},{"slotId":"common:4","relicId":120027,"quality":4,"bought":false},{"slotId":"common:5","relicId":120034,"quality":4,"bought":false}]}
    },
    MissionData: {
      listTime: {"Kill":4254,"TreasureUp":0,"TalentUp":0,"EquipUp":0},
      achievementInfo: [{"type":1,"num":9,"reward":[111001,111002,111003,111004,111005,111006,111007,111008]},{"type":11,"num":838,"reward":[111107,111108,111109,111110,111111]},{"type":8,"num":7568300,"reward":[111084,111085,111086,111087,111088,111089,111090,111091,111092,111093]},{"type":2,"num":9,"reward":[111016]},{"type":12,"num":66,"reward":[111113,111114,111115,111116,111117,111118,111119,111120,111121,111122,111123,111124,111125,111126,111127,111128,111129,111130,111131,111132]},{"type":9,"num":7300,"reward":[111094,111095,111096,111097,111098,111099]},{"type":3,"num":0,"reward":[111031,111032,111033,111034,111035,111036,111037,111038,111039]},{"type":10,"num":0,"reward":[111100,111101,111102,111103,111104,111105]}],
      achievementPoint: 2530,
      achievementReward: [3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
      vesion: 1,
      taskInfo: {"id":4,"type":3,"num":0,"stage":0},
      quests: [{"id":4,"type":3,"num":0,"stage":0},{"id":5,"type":5,"num":0,"stage":0},{"id":6,"type":7,"num":0,"stage":0}],
      questCursor: 7
    },
    DailyData: {
      signDay: 7,
      signReward: 0,
      onlineTime: 1116,
      onlineTimeReward: [1,1,1],
      subGameTime: [],
      vesion: 2
    },
    GuideData: {
      GroupId: 7,
      stepId: 0,
      tips: [],
      listTime: {}
    }
  },
  { // Stage 10 cleared
    UserData: {
      goldNum: 11079060,
      wallDefenseBestWave: 0,
      diamondNum: 8080,
      powerNum: 25,
      energyItems: 0,
      energyItemUseRevision: 0,
      curStage: 11,
      maxStage: 11,
      maxOrder: 0,
      stageInfo: [7,7,7,7,7,7,7,7,7,7],
      rewardInfo: [7,7,7,7,7,7,7,7,7,7],
      functionUnlockInfo: [],
      followMode: 1,
      talentInfo: [],
      treasureInfo: [{"id":120001,"level":1,"frame":1}],
      shopInfo: [],
      personLevel: [1,1,1,1,1,1],
      version: 1,
      equipmentProgressionVersion: 1,
      heroEquipmentVersion: 1,
      secondaryEquipmentVersion: 1,
      shopState: {"version":1,"revision":20,"generation":10,"refreshCount":0,"dailyClaimed":true,"slots":[{"slotId":"legendary:0","relicId":120002,"quality":1,"bought":false},{"slotId":"legendary:1","relicId":120028,"quality":1,"bought":false},{"slotId":"rare:0","relicId":120046,"quality":3,"bought":false},{"slotId":"rare:1","relicId":120030,"quality":3,"bought":false},{"slotId":"rare:2","relicId":120018,"quality":3,"bought":false},{"slotId":"rare:3","relicId":120012,"quality":3,"bought":false},{"slotId":"common:0","relicId":120021,"quality":4,"bought":false},{"slotId":"common:1","relicId":120038,"quality":4,"bought":false},{"slotId":"common:2","relicId":120045,"quality":4,"bought":false},{"slotId":"common:3","relicId":120024,"quality":4,"bought":false},{"slotId":"common:4","relicId":120039,"quality":4,"bought":false},{"slotId":"common:5","relicId":120035,"quality":4,"bought":false}]}
    },
    MissionData: {
      listTime: {"Kill":4935,"TreasureUp":0,"TalentUp":0,"EquipUp":0},
      achievementInfo: [{"type":1,"num":10,"reward":[111001,111002,111003,111004,111005,111006,111007,111008,111009]},{"type":11,"num":915,"reward":[111107,111108,111109,111110,111111]},{"type":8,"num":11079060,"reward":[111084,111085,111086,111087,111088,111089,111090,111091,111092,111093]},{"type":2,"num":10,"reward":[111016,111017]},{"type":12,"num":73,"reward":[111113,111114,111115,111116,111117,111118,111119,111120,111121,111122,111123,111124,111125,111126,111127,111128,111129,111130,111131,111132]},{"type":9,"num":8080,"reward":[111094,111095,111096,111097,111098,111099]},{"type":3,"num":0,"reward":[111031,111032,111033,111034,111035,111036,111037,111038,111039,111040]},{"type":10,"num":0,"reward":[111100,111101,111102,111103,111104,111105]}],
      achievementPoint: 2830,
      achievementReward: [3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
      vesion: 1,
      taskInfo: {"id":4,"type":3,"num":0,"stage":0},
      quests: [{"id":4,"type":3,"num":0,"stage":0},{"id":5,"type":5,"num":0,"stage":0},{"id":6,"type":7,"num":0,"stage":0}],
      questCursor: 7
    },
    DailyData: {
      signDay: 7,
      signReward: 0,
      onlineTime: 1143,
      onlineTimeReward: [1,1,1],
      subGameTime: [],
      vesion: 2
    },
    GuideData: {
      GroupId: 7,
      stepId: 0,
      tips: [],
      listTime: {}
    }
  },
  { // Stage 11 cleared
    UserData: {
      goldNum: 15363920,
      wallDefenseBestWave: 0,
      diamondNum: 8760,
      powerNum: 25,
      energyItems: 0,
      energyItemUseRevision: 0,
      curStage: 12,
      maxStage: 12,
      maxOrder: 0,
      stageInfo: [7,7,7,7,7,7,7,7,7,7,7],
      rewardInfo: [7,7,7,7,7,7,7,7,7,7,7],
      functionUnlockInfo: [],
      followMode: 1,
      talentInfo: [],
      treasureInfo: [{"id":120001,"level":1,"frame":1}],
      shopInfo: [],
      personLevel: [1,1,1,1,1,1],
      version: 1,
      equipmentProgressionVersion: 1,
      heroEquipmentVersion: 1,
      secondaryEquipmentVersion: 1,
      shopState: {"version":1,"revision":22,"generation":11,"refreshCount":0,"dailyClaimed":true,"slots":[{"slotId":"legendary:0","relicId":120006,"quality":1,"bought":false},{"slotId":"legendary:1","relicId":120002,"quality":1,"bought":false},{"slotId":"rare:0","relicId":120015,"quality":3,"bought":false},{"slotId":"rare:1","relicId":120019,"quality":3,"bought":false},{"slotId":"rare:2","relicId":120040,"quality":3,"bought":false},{"slotId":"rare:3","relicId":120018,"quality":3,"bought":false},{"slotId":"common:0","relicId":120026,"quality":4,"bought":false},{"slotId":"common:1","relicId":120025,"quality":4,"bought":false},{"slotId":"common:2","relicId":120020,"quality":4,"bought":false},{"slotId":"common:3","relicId":120022,"quality":4,"bought":false},{"slotId":"common:4","relicId":120038,"quality":4,"bought":false},{"slotId":"common:5","relicId":120047,"quality":4,"bought":false}]}
    },
    MissionData: {
      listTime: {"Kill":5499,"TreasureUp":0,"TalentUp":0,"EquipUp":0},
      achievementInfo: [{"type":1,"num":11,"reward":[111001,111002,111003,111004,111005,111006,111007,111008,111009]},{"type":11,"num":1074,"reward":[111107,111108,111109,111110,111111]},{"type":8,"num":15363920,"reward":[111084,111085,111086,111087,111088,111089,111090,111091,111092,111093]},{"type":2,"num":11,"reward":[111016,111017]},{"type":12,"num":80,"reward":[111113,111114,111115,111116,111117,111118,111119,111120,111121,111122,111123,111124,111125,111126,111127,111128,111129,111130,111131,111132]},{"type":9,"num":8760,"reward":[111094,111095,111096,111097,111098,111099]},{"type":3,"num":0,"reward":[111031,111032,111033,111034,111035,111036,111037,111038,111039,111040,111041]},{"type":10,"num":0,"reward":[111100,111101,111102,111103,111104,111105]}],
      achievementPoint: 3130,
      achievementReward: [3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
      vesion: 1,
      taskInfo: {"id":4,"type":3,"num":0,"stage":0},
      quests: [{"id":4,"type":3,"num":0,"stage":0},{"id":5,"type":5,"num":0,"stage":0},{"id":6,"type":7,"num":0,"stage":0}],
      questCursor: 7
    },
    DailyData: {
      signDay: 7,
      signReward: 0,
      onlineTime: 1174,
      onlineTimeReward: [1,1,1],
      subGameTime: [],
      vesion: 2
    },
    GuideData: {
      GroupId: 7,
      stepId: 0,
      tips: [],
      listTime: {}
    }
  },
  { // Stage 12 cleared
    UserData: {
      goldNum: 20500380,
      wallDefenseBestWave: 0,
      diamondNum: 9530,
      powerNum: 25,
      energyItems: 0,
      energyItemUseRevision: 0,
      curStage: 13,
      maxStage: 13,
      maxOrder: 0,
      stageInfo: [7,7,7,7,7,7,7,7,7,7,7,7],
      rewardInfo: [7,7,7,7,7,7,7,7,7,7,7,7],
      functionUnlockInfo: [],
      followMode: 1,
      talentInfo: [],
      treasureInfo: [{"id":120001,"level":1,"frame":1}],
      shopInfo: [],
      personLevel: [1,1,1,1,1,1],
      version: 1,
      equipmentProgressionVersion: 1,
      heroEquipmentVersion: 1,
      secondaryEquipmentVersion: 1,
      shopState: {"version":1,"revision":24,"generation":12,"refreshCount":0,"dailyClaimed":true,"slots":[{"slotId":"legendary:0","relicId":120002,"quality":1,"bought":false},{"slotId":"legendary:1","relicId":120005,"quality":1,"bought":false},{"slotId":"rare:0","relicId":120029,"quality":3,"bought":false},{"slotId":"rare:1","relicId":120013,"quality":3,"bought":false},{"slotId":"rare:2","relicId":120030,"quality":3,"bought":false},{"slotId":"rare:3","relicId":120042,"quality":3,"bought":false},{"slotId":"common:0","relicId":120047,"quality":4,"bought":false},{"slotId":"common:1","relicId":120026,"quality":4,"bought":false},{"slotId":"common:2","relicId":120022,"quality":4,"bought":false},{"slotId":"common:3","relicId":120045,"quality":4,"bought":false},{"slotId":"common:4","relicId":120036,"quality":4,"bought":false},{"slotId":"common:5","relicId":120023,"quality":4,"bought":false}]}
    },
    MissionData: {
      listTime: {"Kill":6215,"TreasureUp":0,"TalentUp":0,"EquipUp":0},
      achievementInfo: [{"type":1,"num":12,"reward":[111001,111002,111003,111004,111005,111006,111007,111008,111009,111010]},{"type":11,"num":1221,"reward":[111107,111108,111109,111110,111111]},{"type":8,"num":20500380,"reward":[111084,111085,111086,111087,111088,111089,111090,111091,111092,111093]},{"type":2,"num":12,"reward":[111016,111017]},{"type":12,"num":87,"reward":[111113,111114,111115,111116,111117,111118,111119,111120,111121,111122,111123,111124,111125,111126,111127,111128,111129,111130,111131,111132]},{"type":9,"num":9530,"reward":[111094,111095,111096,111097,111098,111099]},{"type":3,"num":0,"reward":[111031,111032,111033,111034,111035,111036,111037,111038,111039,111040,111041,111042]},{"type":10,"num":0,"reward":[111100,111101,111102,111103,111104,111105]}],
      achievementPoint: 3430,
      achievementReward: [3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
      vesion: 1,
      taskInfo: {"id":4,"type":3,"num":0,"stage":0},
      quests: [{"id":4,"type":3,"num":0,"stage":0},{"id":5,"type":5,"num":0,"stage":0},{"id":6,"type":7,"num":0,"stage":0}],
      questCursor: 7
    },
    DailyData: {
      signDay: 7,
      signReward: 0,
      onlineTime: 1151,
      onlineTimeReward: [1,1,1],
      subGameTime: [],
      vesion: 2
    },
    GuideData: {
      GroupId: 7,
      stepId: 0,
      tips: [],
      listTime: {}
    }
  },
  { // Stage 13 cleared
    UserData: {
      goldNum: 26566940,
      wallDefenseBestWave: 0,
      diamondNum: 10220,
      powerNum: 25,
      energyItems: 0,
      energyItemUseRevision: 0,
      curStage: 14,
      maxStage: 14,
      maxOrder: 0,
      stageInfo: [7,7,7,7,7,7,7,7,7,7,7,7,7],
      rewardInfo: [7,7,7,7,7,7,7,7,7,7,7,7,7],
      functionUnlockInfo: [],
      followMode: 1,
      talentInfo: [],
      treasureInfo: [{"id":120001,"level":1,"frame":1}],
      shopInfo: [],
      personLevel: [1,1,1,1,1,1],
      version: 1,
      equipmentProgressionVersion: 1,
      heroEquipmentVersion: 1,
      secondaryEquipmentVersion: 1,
      shopState: {"version":1,"revision":26,"generation":13,"refreshCount":0,"dailyClaimed":true,"slots":[{"slotId":"legendary:0","relicId":120028,"quality":1,"bought":false},{"slotId":"legendary:1","relicId":120006,"quality":1,"bought":false},{"slotId":"rare:0","relicId":120018,"quality":3,"bought":false},{"slotId":"rare:1","relicId":120014,"quality":3,"bought":false},{"slotId":"rare:2","relicId":120013,"quality":3,"bought":false},{"slotId":"rare:3","relicId":120029,"quality":3,"bought":false},{"slotId":"common:0","relicId":120045,"quality":4,"bought":false},{"slotId":"common:1","relicId":120023,"quality":4,"bought":false},{"slotId":"common:2","relicId":120043,"quality":4,"bought":false},{"slotId":"common:3","relicId":120022,"quality":4,"bought":false},{"slotId":"common:4","relicId":120044,"quality":4,"bought":false},{"slotId":"common:5","relicId":120038,"quality":4,"bought":false}]}
    },
    MissionData: {
      listTime: {"Kill":6816,"TreasureUp":0,"TalentUp":0,"EquipUp":0},
      achievementInfo: [{"type":1,"num":13,"reward":[111001,111002,111003,111004,111005,111006,111007,111008,111009,111010]},{"type":11,"num":1312,"reward":[111107,111108,111109,111110,111111]},{"type":8,"num":26566940,"reward":[111084,111085,111086,111087,111088,111089,111090,111091,111092,111093]},{"type":2,"num":13,"reward":[111016,111017]},{"type":12,"num":94,"reward":[111113,111114,111115,111116,111117,111118,111119,111120,111121,111122,111123,111124,111125,111126,111127,111128,111129,111130,111131,111132]},{"type":9,"num":10220,"reward":[111094,111095,111096,111097,111098,111099]},{"type":3,"num":0,"reward":[111031,111032,111033,111034,111035,111036,111037,111038,111039,111040,111041,111042,111043]},{"type":10,"num":0,"reward":[111100,111101,111102,111103,111104,111105,111106]}],
      achievementPoint: 3730,
      achievementReward: [3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
      vesion: 1,
      taskInfo: {"id":4,"type":3,"num":0,"stage":0},
      quests: [{"id":4,"type":3,"num":0,"stage":0},{"id":5,"type":5,"num":0,"stage":0},{"id":6,"type":7,"num":0,"stage":0}],
      questCursor: 7
    },
    DailyData: {
      signDay: 7,
      signReward: 0,
      onlineTime: 1177,
      onlineTimeReward: [1,1,1],
      subGameTime: [],
      vesion: 2
    },
    GuideData: {
      GroupId: 7,
      stepId: 0,
      tips: [],
      listTime: {}
    }
  },
  { // Stage 14 cleared
    UserData: {
      goldNum: 33640800,
      wallDefenseBestWave: 0,
      diamondNum: 10990,
      powerNum: 25,
      energyItems: 0,
      energyItemUseRevision: 0,
      curStage: 15,
      maxStage: 15,
      maxOrder: 0,
      stageInfo: [7,7,7,7,7,7,7,7,7,7,7,7,7,7],
      rewardInfo: [7,7,7,7,7,7,7,7,7,7,7,7,7,7],
      functionUnlockInfo: [],
      followMode: 1,
      talentInfo: [],
      treasureInfo: [{"id":120001,"level":1,"frame":1}],
      shopInfo: [],
      personLevel: [1,1,1,1,1,1],
      version: 1,
      equipmentProgressionVersion: 1,
      heroEquipmentVersion: 1,
      secondaryEquipmentVersion: 1,
      shopState: {"version":1,"revision":28,"generation":14,"refreshCount":0,"dailyClaimed":true,"slots":[{"slotId":"legendary:0","relicId":120001,"quality":1,"bought":false},{"slotId":"legendary:1","relicId":120005,"quality":1,"bought":false},{"slotId":"rare:0","relicId":120017,"quality":3,"bought":false},{"slotId":"rare:1","relicId":120029,"quality":3,"bought":false},{"slotId":"rare:2","relicId":120015,"quality":3,"bought":false},{"slotId":"rare:3","relicId":120046,"quality":3,"bought":false},{"slotId":"common:0","relicId":120039,"quality":4,"bought":false},{"slotId":"common:1","relicId":120043,"quality":4,"bought":false},{"slotId":"common:2","relicId":120026,"quality":4,"bought":false},{"slotId":"common:3","relicId":120038,"quality":4,"bought":false},{"slotId":"common:4","relicId":120022,"quality":4,"bought":false},{"slotId":"common:5","relicId":120044,"quality":4,"bought":false}]}
    },
    MissionData: {
      listTime: {"Kill":7460,"TreasureUp":0,"TalentUp":0,"EquipUp":0},
      achievementInfo: [{"type":1,"num":14,"reward":[111001,111002,111003,111004,111005,111006,111007,111008,111009,111010,111011]},{"type":11,"num":1441,"reward":[111107,111108,111109,111110,111111]},{"type":8,"num":33640800,"reward":[111084,111085,111086,111087,111088,111089,111090,111091,111092,111093]},{"type":2,"num":14,"reward":[111016,111017]},{"type":12,"num":101,"reward":[111113,111114,111115,111116,111117,111118,111119,111120,111121,111122,111123,111124,111125,111126,111127,111128,111129,111130,111131,111132]},{"type":9,"num":10990,"reward":[111094,111095,111096,111097,111098,111099]},{"type":3,"num":0,"reward":[111031,111032,111033,111034,111035,111036,111037,111038,111039,111040,111041,111042,111043,111044]},{"type":10,"num":0,"reward":[111100,111101,111102,111103,111104,111105,111106]}],
      achievementPoint: 4030,
      achievementReward: [3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3,3],
      vesion: 1,
      taskInfo: {"id":4,"type":3,"num":0,"stage":0},
      quests: [{"id":4,"type":3,"num":0,"stage":0},{"id":5,"type":5,"num":0,"stage":0},{"id":6,"type":7,"num":0,"stage":0}],
      questCursor: 7
    },
    DailyData: {
      signDay: 7,
      signReward: 0,
      onlineTime: 1200,
      onlineTimeReward: [1,1,1],
      subGameTime: [],
      vesion: 2
    },
    GuideData: {
      GroupId: 7,
      stepId: 0,
      tips: [],
      listTime: {}
    }
  }
];

exports.list = function () {
  return baselines.map(function (entry, index) {
    return { stage: index + 1, gold: entry.UserData.goldNum, gems: entry.UserData.diamondNum };
  });
};

exports.records = function (stage, prefix, now) {
  if (!Number.isSafeInteger(stage) || stage < 1 || stage > baselines.length) throw Error("This stage save is unavailable.");
  var entry = JSON.parse(JSON.stringify(baselines[stage - 1]));
  // Treat each baseline as having finished its clear today. Normal daily
  // rollover resumes from that date when the player loads the slot.
  entry.UserData.powerUpdateTime = entry.MissionData.time = entry.DailyData.time = now;
  entry.UserData.shopState.day = require("ShopCore").localDay(now);
  var records = {};
  Object.keys(entry).forEach(function (name) {
    entry[name].sft = Math.round(now / 1000);
    records[prefix + name] = JSON.stringify(entry[name]);
  });
  return records;
};
