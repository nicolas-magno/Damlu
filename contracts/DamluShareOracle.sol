// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice Publica o valor diário fictício da cota em centavos de BRL por unidade.
contract DamluShareOracle {
    address public immutable publisher;
    uint64 public latestDay;
    mapping(uint64 => uint256) public valueByDay;

    event DailyValuePublished(uint64 indexed day, uint256 valueBRLCents);
    error Unauthorized();
    error InvalidDailyValue();

    constructor() { publisher = msg.sender; }

    function publish(uint64 day, uint256 valueBRLCents) external {
        if (msg.sender != publisher) revert Unauthorized();
        if (day != block.timestamp / 1 days || day <= latestDay || valueBRLCents == 0) revert InvalidDailyValue();
        latestDay = day;
        valueByDay[day] = valueBRLCents;
        emit DailyValuePublished(day, valueBRLCents);
    }
}
