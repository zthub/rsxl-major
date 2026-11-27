import Mob          from "./Mob.js";



/**
 * Defender Normal Mob
 * @extends {Mob}
 */
export default class NormalMob extends Mob {

    /**
     * Defender Normal Mob constructor
     * @param {Object} data
     */
    constructor(data) {
        super();

        this.name      = "普通怪";
        this.slogan    = "常规敌人";
        this.text      = "没有特殊能力的常规敌人";
        this.color     = "rgb(150, 150, 150)";

        this.interval  = 400;
        this.amount    = 10;
        this.bosses    = 1;
        this.lifeMult  = 1;
        this.baseSpeed = 1;
        this.money     = 1;
        this.defense   = 0;
        this.content   = `<div class="normal-mob"></div>`;

        this.init(data);
    }
}
