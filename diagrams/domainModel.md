classDiagram
direction TB

namespace BeforeGame {
    class User
    class Lobby
}

namespace InGame {
    class Game
    class Player
    class PlayerMat
    class Hand
    class DrawPile
    class DiscardPile
    class RegisterSlot
    class Round
    class Phase
    class ProgrammingPhase
    class ActivationPhase
    class Robot
    class Map
    class StartBoard
    class GameBoard
    class Tile
    class ActiveObject
    class PriorityAntenna
    class ConveyorBelt
    class PushPanel
    class Gear
    class Pit
    class Checkpoint
    class Laser
    class SpawnPoint
    class Wall
    class Card
    class ProgrammingCard
    class DamageCard
    class Move {
        distance
    }
    class BackUp
    class Turn {
        degree
    }
    class Again
    class SpecialProgrammingCard
    class WeaselRoutine
    class SandboxRoutine
    class Spam
}

User "1" -- "0..*" Player
User "1" -- "0..1" Lobby : creates
User "1..6" -- "0..1" Lobby : joins
Lobby "1" -- "0..1" Game

Game "1" -- "2..6" Player
Game "1" -- "1" Map
Game "1" -- "1..*" Round
Round "1" -- "2" Phase

Player "1" -- "1" Robot
Player *-- "1" PlayerMat

PlayerMat *-- "1" Hand
PlayerMat *-- "1" DrawPile
PlayerMat *-- "1" DiscardPile
PlayerMat *-- "5" RegisterSlot

Hand "0..1" -- "0..9" Card
DrawPile "0..1" -- "0..*" Card
DiscardPile "0..1" -- "0..*" Card
RegisterSlot "0..1" -- "0..1" Card
Player "0..1" -- "0..*" Card : holds in hand

Card <|-- ProgrammingCard
Card <|-- DamageCard
Card <|-- SpecialProgrammingCard

SpecialProgrammingCard <|-- WeaselRoutine
SpecialProgrammingCard <|-- SandboxRoutine

ProgrammingCard <|-- Move
ProgrammingCard <|-- BackUp
ProgrammingCard <|-- Turn
ProgrammingCard <|-- Again

DamageCard <|-- Spam

Map "1" -- "1..*" GameBoard
Map "1" -- "1" StartBoard

StartBoard "0..1" -- "30" Tile
GameBoard "0..1" -- "100" Tile
Robot "0..1" -- "1" Tile : occupies

Tile *-- "0..1" Checkpoint

Tile  *-- "0..4" Wall
Tile *-- "0..*" ActiveObject
Tile *-- "0..1" PriorityAntenna
Tile *-- "0..1" SpawnPoint
Tile *-- "0..1" Pit

StartBoard "1" -- "1" PriorityAntenna
Player "0..*" -- "0..*" Checkpoint : has reached

ActiveObject <|-- ConveyorBelt
ActiveObject <|-- Gear
ActiveObject <|-- PushPanel
ActiveObject <|-- Laser

Phase <|-- ProgrammingPhase
Phase <|-- ActivationPhase