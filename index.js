/* Mahdollisiman yksinkertinen chatti Socket.io:lla toteutettuna.
 * Socket.io:n toiminta perustuu eventteihin. Socket-luokka
 * perii Noden events.eventEmitter-luokan, joten socket-olio
 * voi emitoida eventtejä.
 *
 * Tässä tiedostossa on serveri, joka käynnistyy komennolla node server.
 * Clientit ovat osoitteissa http://localhost:3010/client.html
 */

const http = require('http');
const fs = require('fs');
const socketIo = require('socket.io');
const Moniker = require('moniker');

const port = 3010;
let users = [];
let choices = {};
let scores = {};

// Palvelimen handleri, joka lähettää HTML-tiedoston
const handler = (req, res) => {
  fs.readFile('./client.html', (err, data) => {
    if (err) {
      res.writeHead(500);
      return res.end('Error loading page.html');
    }
    res.writeHead(200);
    res.end(data);
  });
};

// Luo HTTP-palvelimen ja Socket.io:n
const app = http.createServer(handler);
const io = socketIo(app);

app.listen(port, () => {
  console.log(`Server running at http://localhost:${port}/`);
});

// Socket.io eventit
io.sockets.on('connection', (socket) => {
  if (users.length >= 2) {
    socket.emit('response', { message: 'Sorry, the game is full.' });
    socket.disconnect();
    return;
  }

  const user = addUser();
  socket.user = user;
  scores[user.name] = 0;
  socket.emit('welcome', { name: user.name });
  io.sockets.emit('score_update', scores);

  //kun tehdään valinta
  socket.on('choice', (data) => {
    const choice = data.choice;

    if (!['rock', 'paper', 'scissors'].includes(choice)) {
      socket.emit('response', {
        message:
          'Invalid choice! Please choose "rock", "paper", or "scissors".',
      });
      return;
    }

    choices[user.name] = choice;
    socket.emit('choice', { choice: choice });
    if (Object.keys(choices).length == 2) {
      const playerNames = Object.keys(choices);
      const choice1 = choices[playerNames[0]];
      const choice2 = choices[playerNames[1]];

      if (!(playerNames[0] in scores)) scores[playerNames[0]] = 0;
      if (!(playerNames[1] in scores)) scores[playerNames[1]] = 0;

      const result = compareChoices(choice1, choice2);
      const winner = getWinner(choice1, choice2, playerNames);

      if (winner) {
        scores[winner] = (scores[winner] || 0) + 1;
      }

      let message = result;
      if (winner && scores[winner] >= 2) {
        message += `\n${winner} wins the match (best of 3)!`;
        io.sockets.emit('response', { message });
        io.sockets.emit('score_update', scores);
        resetGame();
      } else {
        io.sockets.emit('response', { message });
        io.sockets.emit('score_update', scores);
        choices = {};
      }
    }
  });
  //uuden pelin aloitus
  socket.on('new_game', () => {
    choices = {};
    io.sockets.emit('clear_chat');
    io.sockets.emit('clear_choice');
    resetGame();
    io.sockets.emit('response', {
      message: 'A new game has started! Please make your choice.',
    });
  });
  //disconnectaus
  socket.on('disconnect', () => {
    if (socket.user) {
      removeUser(socket.user);
      delete scores[socket.user.name];
      io.sockets.emit('score_update', scores);
    }
  });
});
//eri pelaajien valintojen vertailu (mikä voittaa minkäkin)
const compareChoices = (choice1, choice2) => {
  if (choice1 === choice2) {
    return `It's a tie! Both players chose ${choice1}.`;
  }

  if (
    (choice1 === 'rock' && choice2 === 'scissors') ||
    (choice1 === 'scissors' && choice2 === 'paper') ||
    (choice1 === 'paper' && choice2 === 'rock')
  ) {
    return `${Object.keys(choices)[0]} wins! ${capitalize(
      choice1
    )} beats ${capitalize(choice2)}.`;
  }

  return `${Object.keys(choices)[1]} wins! ${capitalize(
    choice2
  )} beats ${capitalize(choice1)}.`;
};

const capitalize = (str) => str.charAt(0).toUpperCase() + str.slice(1);
//käyttäjän lisääminen
const addUser = () => {
  const user = { name: Moniker.choose() };
  users.push(user);
  console.log(users);
  return user;
};
//käyttäjän poistaminen
const removeUser = (user) => {
  users = users.filter((u) => u !== user);
};

//voittajan määritys
const getWinner = (choice1, choice2, players) => {
  if (choice1 === choice2) return null;

  if (
    (choice1 === 'rock' && choice2 === 'scissors') ||
    (choice1 === 'scissors' && choice2 === 'paper') ||
    (choice1 === 'paper' && choice2 === 'rock')
  ) {
    return players[0];
  }

  return players[1];
};
//pelin resetointi
const resetGame = () => {
  choices = {};
  scores = {};
  io.sockets.emit('clear_choice');
  io.sockets.emit('score_update', {});
  io.sockets.emit('response', {
    message: 'New match starting! Please make your choice.',
  });
};
