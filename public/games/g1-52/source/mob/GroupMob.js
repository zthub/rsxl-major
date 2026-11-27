import Mob          from "./Mob.js";



/**
 * Defender Group Mob
 * @extends {Mob}
 */
export default class GroupMob extends Mob {

    /**
     * Defender Group Mob constructor
     * @param {Object} data
     */
    constructor(data) {
        super();

        this.name      = "群蜂怪";
        this.slogan    = "成群结队";
        this.text      = "数量庞大、密集出动的敌人";
        this.color     = "rgb(138, 152, 239)";

        this.interval  = 100;
        this.amount    = 10;
        this.bosses    = 2;
        this.lifeMult  = 1;
        this.baseSpeed = 1;
        this.money     = 1;
        this.defense   = 0;
        this.content   = `<div class="group-mob"></div>`;

        this.init(data);
    }
}
